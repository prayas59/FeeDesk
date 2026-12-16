import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { isEmail } from 'class-validator';
import { AppModule } from '../app.module';
import { PasswordService } from '../auth/services/password.service';
import { IdentityRepository } from '../users/repositories/identity.repository';

/** Offline operator recovery. Never runs during application startup. */
async function recoverPlatform() {
  if (process.env.ALLOW_PLATFORM_PASSWORD_RECOVERY !== 'true') {
    throw new Error(
      'Explicit ALLOW_PLATFORM_PASSWORD_RECOVERY=true is required',
    );
  }
  const email = process.env.RECOVERY_PLATFORM_EMAIL?.trim().toLowerCase();
  const password = process.env.RECOVERY_PLATFORM_PASSWORD;
  if (
    !email ||
    !isEmail(email) ||
    email.length > 254 ||
    !password ||
    password.length < 12 ||
    password.length > 128
  ) {
    throw new Error(
      'Set a valid RECOVERY_PLATFORM_EMAIL and 12–128 character RECOVERY_PLATFORM_PASSWORD',
    );
  }
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const identities = app.get(IdentityRepository);
    const hash = await app.get(PasswordService).hash(password);
    if (!(await identities.resetPlatformAdmin(email, hash)))
      throw new Error('Active platform administrator not found');
    console.log(
      'Platform password reset. Existing sessions are invalidated; change the temporary password at login.',
    );
  } finally {
    await app.close();
  }
}
void recoverPlatform().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'Platform recovery failed',
  );
  process.exitCode = 1;
});
