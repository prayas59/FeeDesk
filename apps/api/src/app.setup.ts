import {
  BadRequestException,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { json, raw, Request, Response, NextFunction } from 'express';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { AppEnvironment } from './config/environment';

export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService<AppEnvironment, true>);
  app.setGlobalPrefix('api');
  app.use(cookieParser());
  // Preserve exact webhook bytes before the normal JSON parser runs.
  app.use('/api/students/import', json({ limit: '512kb' }));
  app.use(
    '/api/webhooks/gateway',
    raw({ type: '*/*', limit: '64kb', inflate: false }),
  );
  app.use(
    '/api/webhooks/gateway',
    (
      error: { status?: number },
      _req: Request,
      res: Response,
      next: NextFunction,
    ) => {
      if (error.status === 413) {
        res.status(413).json({
          error: {
            code: 'PAYLOAD_TOO_LARGE',
            message: 'Webhook body is too large',
          },
        });
      } else if (error.status === 415) {
        res.status(415).json({
          error: {
            code: 'UNSUPPORTED_MEDIA_TYPE',
            message: 'Compressed webhooks are not supported',
          },
        });
      } else next(error);
    },
  );
  // Nest detects a mounted JSON parser globally, even when it has a path prefix.
  // Register the default parser explicitly for all remaining API routes.
  app.use(json({ limit: '100kb' }));
  app.use(
    (
      error: { status?: number },
      _req: Request,
      res: Response,
      next: NextFunction,
    ) => {
      if (
        error.status === 400 ||
        error.status === 413 ||
        error.status === 415
      ) {
        const status = error.status;
        res.status(status).json({
          error: {
            code:
              status === 413
                ? 'PAYLOAD_TOO_LARGE'
                : status === 415
                  ? 'UNSUPPORTED_MEDIA_TYPE'
                  : 'BAD_REQUEST',
            message:
              status === 413
                ? 'Request body is too large'
                : 'Invalid request body',
          },
        });
      } else next(error);
    },
  );
  // Swagger UI requires inline scripts in development.
  const secureHeaders = helmet();
  const docsHeaders = helmet({
    contentSecurityPolicy: {
      directives: {
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
      },
    },
  });
  const swaggerEnabled = config.get('SWAGGER_ENABLED', { infer: true });
  app.use(
    (
      req: import('express').Request,
      res: import('express').Response,
      next: import('express').NextFunction,
    ) => {
      if (swaggerEnabled && req.path.startsWith('/api/docs'))
        docsHeaders(req, res, next);
      else secureHeaders(req, res, next);
    },
  );
  app.enableCors({
    origin: config.get('WEB_ORIGIN', { infer: true }),
    credentials: true,
    exposedHeaders: ['X-Request-Id'],
  });
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      exceptionFactory: () =>
        new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
        }),
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());

  if (swaggerEnabled) {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('FeeDesk API')
        .setDescription('Multi-school fee collection API')
        .setVersion('0.1.0')
        .addBearerAuth()
        .addApiKey(
          { type: 'apiKey', in: 'header', name: 'X-School-Id' },
          'school',
        )
        .build(),
    );
    SwaggerModule.setup('api/docs', app, document, {
      swaggerOptions: { persistAuthorization: false },
    });
  }
}
