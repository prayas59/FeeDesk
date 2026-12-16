import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model } from 'mongoose';
import { TenantContext } from '../../common/security/principal.interface';
import { TenantRepository } from '../../common/tenancy/tenant.repository';
import { Refund, RefundState } from '../schemas/refund.schema';

@Injectable()
export class RefundRepository extends TenantRepository<Refund> {
  constructor(@InjectModel(Refund.name) model: Model<Refund>) {
    super(model);
  }

  createWithId(
    tenant: TenantContext,
    id: string,
    data: Omit<Refund, 'schoolId' | 'createdAt' | 'updatedAt'>,
    session: ClientSession,
  ) {
    return new this.model({ ...data, _id: id, schoolId: tenant.schoolId }).save(
      { session },
    );
  }

  byEvent(tenant: TenantContext, eventId: string, session: ClientSession) {
    return this.model
      .findOne(this.scope(tenant, { gatewayEventId: eventId }), null, {
        session,
      })
      .lean()
      .exec();
  }

  processed(
    tenant: TenantContext,
    id: string,
    date: Date,
    session: ClientSession,
  ) {
    return this.model
      .findOneAndUpdate(
        this.scope(tenant, { _id: id, state: RefundState.Pending }),
        { $set: { state: RefundState.Processed, processedAt: date } },
        { returnDocument: 'after', session },
      )
      .lean()
      .exec();
  }
}
