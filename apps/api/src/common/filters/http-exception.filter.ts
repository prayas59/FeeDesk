import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import { ErrorResponseDto } from '../dto/error-response.dto';

const STATUS_CODES: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  429: 'TOO_MANY_REQUESTS',
  503: 'SERVICE_UNAVAILABLE',
};

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    let code = STATUS_CODES[status] ?? 'INTERNAL_ERROR';
    let message = status >= 500 ? 'Service unavailable' : 'Request failed';
    if (exception instanceof HttpException) {
      const body = exception.getResponse();
      if (typeof body === 'string' && status < 500) message = body;
      if (typeof body === 'object' && body !== null) {
        const detail = body as { code?: unknown; message?: unknown };
        if (typeof detail.code === 'string') code = detail.code;
        if (typeof detail.message === 'string' && status < 500)
          message = detail.message;
      }
    }
    if (status >= 500) {
      this.logger.error(
        exception instanceof Error ? exception.stack : 'Unhandled exception',
      );
    }
    const body: ErrorResponseDto = { error: { code, message } };
    response.status(status).json(body);
  }
}
