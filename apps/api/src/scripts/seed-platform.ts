import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { isEmail } from 'class-validator';
import { AppModule } from '../app.module';
import { PasswordService } from '../auth/services/password.service';
import { UserRole } from '../common/security/role.enum';
import { IdentityRepository } from '../users/repositories/identity.repository';

async function seedPlatform(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Development bootstrap is disabled in production');
  }
  const email = process.env.SEED_PLATFORM_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_PLATFORM_PASSWORD;
  if (
    !email ||
    !isEmail(email) ||
    email.length > 254 ||
    !password ||
    password.length < 12 ||
    password.length > 128
  ) {
    throw new Error(
      'Set a valid SEED_PLATFORM_EMAIL and a 12–128 character SEED_PLATFORM_PASSWORD',
    );
  }
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const identities = app.get(IdentityRepository);
    const existing = await identities.findByEmail(email);
    if (existing) {
      if (existing.role !== UserRole.PlatformAdmin || existing.schoolId) {
        throw new Error('Email already belongs to a different identity');
      }
      console.log(
        'Platform admin already exists; credentials were left unchanged.',
      );
      return;
    }
    const passwordHash = await app.get(PasswordService).hash(password);
    await identities.create({
      name: 'Platform Admin',
      normalizedEmail: email,
      passwordHash,
      role: UserRole.PlatformAdmin,
      mustChangePassword: true,
    });
    console.log(
      'Platform admin created. Change the temporary password after login.',
    );
  } finally {
    await app.close();
  }
}

void seedPlatform().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'Platform bootstrap failed',
  );
  process.exitCode = 1;
});
