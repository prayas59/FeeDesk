import 'reflect-metadata';
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import { NestFactory } from '@nestjs/core';
import { getConnectionToken } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import { AppModule } from '../app.module';
import { AuditService } from '../audit/audit.service';
import { PasswordService } from '../auth/services/password.service';
import { TenantContext } from '../common/security/principal.interface';
import { UserRole } from '../common/security/role.enum';
import { InvoiceRepository } from '../invoices/repositories/invoice.repository';
import { Invoice, InvoiceStatus } from '../invoices/schemas/invoice.schema';
import { normalizeClass, PeopleService } from '../people/people.service';
import { StudentRepository } from '../people/repositories/student.repository';
import { SchoolsService } from '../schools/schools.service';
import { IdentityRepository } from '../users/repositories/identity.repository';

async function seedDemo() {
  if (process.env.NODE_ENV === 'production')
    throw new Error('Demo seeding is disabled in production');
  const { values } = parseArgs({
    options: { invoices: { type: 'string', default: '10' } },
  });
  const count = Number(values.invoices);
  if (
    !/^\d+$/.test(values.invoices) ||
    !Number.isSafeInteger(count) ||
    count > 1_000_000
  ) {
    throw new Error('--invoices must be an integer between 0 and 1000000');
  }
  const email = (process.env.SEED_PLATFORM_EMAIL ?? 'platform@feedesk.local')
    .trim()
    .toLowerCase();
  const platformPassword = process.env.SEED_PLATFORM_PASSWORD;
  const demoPassword = process.env.SEED_DEMO_PASSWORD;
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !platformPassword ||
    platformPassword.length < 12 ||
    platformPassword.length > 128 ||
    !demoPassword ||
    demoPassword.length < 12 ||
    demoPassword.length > 128
  ) {
    throw new Error(
      'Set SEED_PLATFORM_EMAIL and both 12–128 character seed passwords',
    );
  }
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const identities = app.get(IdentityRepository);
    const platform = await identities.findByEmail(email);
    if (
      platform &&
      (platform.role !== UserRole.PlatformAdmin || platform.schoolId)
    ) {
      throw new Error('Platform email belongs to another identity');
    }
    const platformId = platform
      ? String(platform._id)
      : String(
          (
            await identities.create({
              name: 'Platform Admin',
              normalizedEmail: email,
              passwordHash: await app
                .get(PasswordService)
                .hash(platformPassword),
              role: UserRole.PlatformAdmin,
              mustChangePassword: true,
            })
          )[0]!._id,
        );
    const connection = app.get<Connection>(getConnectionToken());
    const people = app.get(PeopleService);
    const students = app.get(StudentRepository);
    const invoices = app.get(InvoiceRepository);
    const audit = app.get(AuditService);
    const schools = app.get(SchoolsService);
    let inserted = 0;
    for (const [schoolIndex, name] of [
      'Maple Academy',
      'River School',
    ].entries()) {
      const slug = schoolIndex === 0 ? 'maple' : 'river';
      const adminEmail = 'admin.' + slug + '@example.test';
      let admin = await identities.findByEmail(adminEmail);
      if (admin && (admin.role !== UserRole.SchoolAdmin || !admin.schoolId))
        throw new Error('Demo admin email is occupied');
      if (!admin) {
        await schools.create(
          {
            name,
            timezone: 'Asia/Kolkata',
            admin: {
              name: name + ' Admin',
              email: adminEmail,
              password: demoPassword,
            },
          },
          platformId,
        );
        admin = await identities.findByEmail(adminEmail);
      }
      if (!admin?.schoolId) throw new Error('Demo admin missing');
      const tenant: TenantContext = {
        schoolId: String(admin.schoolId),
        actorId: String(admin._id),
        role: UserRole.SchoolAdmin,
      };
      if ((await schools.own(tenant)).name !== name)
        throw new Error('Demo admin belongs to a different school');
      const parentIds: string[] = [];
      for (let i = 1; i <= 2; i++) {
        const parentEmail = 'parent' + i + '.' + slug + '@example.test';
        let parent = await identities.findByEmail(parentEmail);
        if (
          parent &&
          (parent.role !== UserRole.Parent ||
            String(parent.schoolId) !== tenant.schoolId)
        )
          throw new Error('Demo parent email is occupied');
        if (!parent) {
          await people.createParent(tenant, {
            name: 'Parent ' + i + ' ' + slug,
            email: parentEmail,
            password: demoPassword,
          });
          parent = await identities.findByEmail(parentEmail);
        }
        if (!parent) throw new Error('Demo parent missing');
        parentIds.push(String(parent._id));
      }
      const studentRows: Array<{
        id: string;
        name: string;
        className: string;
      }> = [];
      for (let i = 1; i <= 5; i++) {
        const roll = 'DEMO-0' + i;
        const existing = (await students.find(tenant, { rollKey: roll }))[0];
        const student = existing
          ? {
              id: String(existing._id),
              name: existing.name,
              class: existing.className,
            }
          : await people.createStudent(tenant, {
              name: 'Student ' + i + ' ' + slug,
              class: 'Grade ' + ((i % 2) + 5),
              rollNumber: roll,
              parentIds,
            });
        studentRows.push({
          id: student.id,
          name: student.name,
          className: student.class,
        });
      }
      // Distribute the requested total across the two schools. Stable IDs make reruns safe.
      const localCount =
        Math.floor(count / 2) + (schoolIndex === 0 ? count % 2 : 0);
      for (let offset = 0; offset < localCount; offset += 500) {
        const rows: Array<{ id: string; invoice: Omit<Invoice, 'schoolId'> }> =
          [];
        for (
          let index = offset;
          index < Math.min(offset + 500, localCount);
          index++
        ) {
          const student = studentRows[index % studentRows.length]!;
          const date = new Date('2026-01-01T00:00:00.000Z');
          const id = createHash('sha256')
            .update('feedesk-demo-v1:' + tenant.schoolId + ':' + index)
            .digest('hex')
            .slice(0, 24);
          rows.push({
            id,
            invoice: {
              studentId: student.id,
              studentName: student.name,
              className: student.className,
              classKey: normalizeClass(student.className),
              lineItems: [
                {
                  description: 'Demo tuition ' + (index + 1),
                  amountPaise: 125000,
                },
              ],
              totalPaise: 125000,
              paidPaise: 0,
              capturedEver: false,
              status: InvoiceStatus.Issued,
              dueDate: '2027-01-31',
              activeOrderId: null,
              issuedAt: date,
              createdAt: date,
              updatedAt: date,
            },
          });
        }
        const added = await connection.transaction(async (session) => {
          const ids = await invoices.seedBatch(tenant, rows, session);
          await audit.invoicesSeeded(tenant, ids, session);
          return ids.length;
        });
        inserted += added;
      }
    }
    console.log(
      'Demo seed complete. New invoices: ' +
        inserted +
        '. Existing credentials and invoices were preserved.',
    );
    console.log(
      'Demo admin emails: admin.maple@example.test, admin.river@example.test',
    );
    console.log(
      'Demo parent emails: parent1.maple@example.test, parent2.maple@example.test (and river equivalents).',
    );
  } finally {
    await app.close();
  }
}

void seedDemo().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Demo seed failed');
  process.exitCode = 1;
});
