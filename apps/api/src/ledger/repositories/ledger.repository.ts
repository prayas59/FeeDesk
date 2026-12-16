import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model } from 'mongoose';
import { TenantContext } from '../../common/security/principal.interface';
import { TenantRepository } from '../../common/tenancy/tenant.repository';
import { LedgerEntry } from '../schemas/ledger-entry.schema';

@Injectable()
export class LedgerRepository extends TenantRepository<LedgerEntry> {
  constructor(@InjectModel(LedgerEntry.name) model: Model<LedgerEntry>) {
    super(model);
  }

  forInvoice(tenant: TenantContext, invoiceId: string) {
    return this.model
      .find(this.scope(tenant, { invoiceId }))
      .sort({ occurredAt: 1, _id: 1 })
      .lean()
      .exec();
  }

  append(
    tenant: TenantContext,
    entry: Omit<LedgerEntry, 'schoolId' | 'createdAt'>,
    session: ClientSession,
  ) {
    return this.create(tenant, entry, session);
  }
}
