import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model } from 'mongoose';
import { TenantContext } from '../common/security/principal.interface';
import { AuditRepository } from './audit.repository';
import { AuditEntry } from './schemas/audit.schema';

@Injectable()
export class AuditService {
  constructor(
    @InjectModel(AuditEntry.name) private readonly entries: Model<AuditEntry>,
    private readonly repository: AuditRepository,
  ) {}

  async record(
    tenant: TenantContext,
    action: string,
    entityId: string,
    session: ClientSession,
    metadata?: { amountPaise?: number; reason?: string },
  ) {
    await this.repository.create(
      tenant,
      { actorId: tenant.actorId, action, entityId, metadata },
      session,
    );
  }

  async invoicesSeeded(
    tenant: TenantContext,
    ids: string[],
    session: ClientSession,
  ) {
    if (!tenant.schoolId || !ids.length) return;
    await this.entries.insertMany(
      ids.map((entityId) => ({
        schoolId: tenant.schoolId,
        actorId: tenant.actorId,
        action: 'invoice.issued',
        entityId,
      })),
      { session },
    );
  }

  async list(tenant: TenantContext, limit: number, cursor?: string) {
    const page = await this.repository.page(tenant, {}, limit, cursor);
    return {
      items: page.items.map((entry) => ({
        id: String(entry._id),
        actorId: String(entry.actorId),
        action: entry.action,
        metadata: entry.metadata,
        entityId: String(entry.entityId),
        createdAt: entry.createdAt,
      })),
      nextCursor: page.nextCursor,
    };
  }

  async platformResetSchoolAdmin(
    schoolId: string,
    actorId: string,
    adminId: string,
    session: ClientSession,
  ) {
    await this.entries.create(
      [
        {
          schoolId,
          actorId,
          action: 'school_admin.password_reset',
          entityId: adminId,
        },
      ],
      { session },
    );
  }

  async schoolCreated(
    schoolId: string,
    actorId: string,
    session: ClientSession,
  ): Promise<void> {
    await this.entries.create(
      [
        {
          schoolId,
          actorId,
          action: 'school.created',
          entityId: schoolId,
        },
      ],
      { session },
    );
  }
}
