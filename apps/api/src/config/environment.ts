import { plainToInstance } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsString,
  Matches,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

class Environment {
  @IsIn(['development', 'test', 'production'])
  NODE_ENV: 'development' | 'test' | 'production' = 'development';

  @IsInt()
  @Min(1)
  @Max(65535)
  API_PORT = 3001;

  @IsString()
  @Matches(/^mongodb(\+srv)?:\/\//)
  MONGODB_URI!: string;

  @IsString()
  @Matches(/^[a-zA-Z0-9_-]+$/)
  MONGODB_DB_NAME = 'feedesk';

  @IsString()
  @Matches(/^https?:\/\/[^/]+$/)
  WEB_ORIGIN = 'http://localhost:3000';

  @IsString()
  @MinLength(32)
  JWT_SECRET!: string;

  @IsString()
  @MinLength(32)
  WEBHOOK_SECRET!: string;

  @IsInt()
  @Min(300)
  @Max(86400)
  JWT_TTL_SECONDS = 3600;

  @IsBoolean()
  SWAGGER_ENABLED = true;
}

export function validateEnvironment(raw: Record<string, unknown>): Environment {
  const config = plainToInstance(Environment, {
    NODE_ENV: raw.NODE_ENV ?? 'development',
    API_PORT: Number(raw.API_PORT ?? 3001),
    MONGODB_URI: raw.MONGODB_URI,
    MONGODB_DB_NAME: raw.MONGODB_DB_NAME ?? 'feedesk',
    WEB_ORIGIN: raw.WEB_ORIGIN ?? 'http://localhost:3000',
    JWT_SECRET: raw.JWT_SECRET,
    WEBHOOK_SECRET: raw.WEBHOOK_SECRET,
    JWT_TTL_SECONDS: Number(raw.JWT_TTL_SECONDS ?? 3600),
    SWAGGER_ENABLED:
      raw.SWAGGER_ENABLED === undefined
        ? raw.NODE_ENV !== 'production'
        : raw.SWAGGER_ENABLED === 'true' || raw.SWAGGER_ENABLED === true,
  });
  if (
    raw.SWAGGER_ENABLED !== undefined &&
    !['true', 'false', true, false].includes(
      raw.SWAGGER_ENABLED as string | boolean,
    )
  ) {
    throw new Error('SWAGGER_ENABLED must be true or false');
  }
  if (
    raw.NODE_ENV === 'production' &&
    typeof raw.JWT_SECRET === 'string' &&
    raw.JWT_SECRET.startsWith('feedesk-local-development-only')
  ) {
    throw new Error('Production requires a unique JWT_SECRET');
  }
  if (
    raw.NODE_ENV === 'production' &&
    typeof raw.WEBHOOK_SECRET === 'string' &&
    raw.WEBHOOK_SECRET.startsWith('feedesk-local-development-only')
  ) {
    throw new Error('Production requires a unique WEBHOOK_SECRET');
  }
  const errors = validateSync(config, { skipMissingProperties: false });
  if (errors.length) {
    // Never include environment values, which may contain credentials.
    throw new Error(
      `Invalid environment settings: ${errors.map((error) => error.property).join(', ')}`,
    );
  }
  return config;
}

export type AppEnvironment = Environment;
