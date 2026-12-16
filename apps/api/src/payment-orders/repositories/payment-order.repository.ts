import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model } from 'mongoose';
import { TenantContext } from '../../common/security/principal.interface';
import { TenantRepository } from '../../common/tenancy/tenant.repository';
import { OrderState, PaymentOrder } from '../schemas/payment-order.schema';

@Injectable()
export class PaymentOrderRepository extends TenantRepository<PaymentOrder> {
  constructor(@InjectModel(PaymentOrder.name) model: Model<PaymentOrder>) {
    super(model);
  }

  createWithId(
    tenant: TenantContext,
    orderId: string,
    data: Omit<PaymentOrder, 'schoolId' | 'createdAt' | 'updatedAt'>,
    session: ClientSession,
  ) {
    return new this.model({
      ...data,
      _id: orderId,
      schoolId: tenant.schoolId,
    }).save({ session });
  }

  resolve(id: string, session?: ClientSession) {
    return this.model.findById(id, null, { session }).lean().exec();
  }

  expired(now: Date) {
    return this.model
      .find({ state: OrderState.Pending, expiresAt: { $lte: now } })
      .sort({ expiresAt: 1 })
      .limit(100)
      .lean()
      .exec();
  }

  setState(
    tenant: TenantContext,
    id: string,
    expected: OrderState,
    state: OrderState,
    session: ClientSession,
  ) {
    return this.model
      .findOneAndUpdate(
        this.scope(tenant, { _id: id, state: expected }),
        { $set: { state } },
        { returnDocument: 'after', session },
      )
      .lean()
      .exec();
  }

  async cancelPending(
    tenant: TenantContext,
    invoiceId: string,
    session: ClientSession,
  ) {
    await this.model
      .updateMany(
        this.scope(tenant, { invoiceId, state: OrderState.Pending }),
        { $set: { state: OrderState.Cancelled } },
        { session },
      )
      .exec();
  }

  timeline(tenant: TenantContext, invoiceId: string, session?: ClientSession) {
    return this.model
      .find(this.scope(tenant, { invoiceId }), null, { session })
      .sort({ createdAt: 1, _id: 1 })
      .limit(100)
      .lean()
      .exec();
  }
}
