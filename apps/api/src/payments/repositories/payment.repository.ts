import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model } from 'mongoose';
import { TenantContext } from '../../common/security/principal.interface';
import { TenantRepository } from '../../common/tenancy/tenant.repository';
import { Payment } from '../schemas/payment.schema';

@Injectable()
export class PaymentRepository extends TenantRepository<Payment> {
  constructor(@InjectModel(Payment.name) model: Model<Payment>) {
    super(model);
  }

  createCapture(
    tenant: TenantContext,
    paymentId: string,
    data: Omit<Payment, 'schoolId' | 'createdAt' | 'updatedAt'>,
    session: ClientSession,
  ) {
    return new this.model({
      ...data,
      _id: paymentId,
      schoolId: tenant.schoolId,
    }).save({ session });
  }

  reserve(
    tenant: TenantContext,
    id: string,
    amount: number,
    session: ClientSession,
  ) {
    return this.model
      .findOneAndUpdate(
        this.scope(tenant, {
          _id: id,
          $expr: {
            $gte: [
              {
                $subtract: [
                  '$capturedPaise',
                  { $add: ['$refundedPaise', '$reservedRefundPaise'] },
                ],
              },
              amount,
            ],
          },
        }),
        { $inc: { reservedRefundPaise: amount } },
        { returnDocument: 'after', session },
      )
      .lean()
      .exec();
  }

  settleRefund(
    tenant: TenantContext,
    id: string,
    amount: number,
    reserved: boolean,
    session: ClientSession,
  ) {
    const condition = reserved
      ? {
          _id: id,
          reservedRefundPaise: { $gte: amount },
          $expr: {
            $gte: [{ $subtract: ['$capturedPaise', '$refundedPaise'] }, amount],
          },
        }
      : {
          _id: id,
          $expr: {
            $gte: [
              {
                $subtract: [
                  '$capturedPaise',
                  { $add: ['$refundedPaise', '$reservedRefundPaise'] },
                ],
              },
              amount,
            ],
          },
        };
    return this.model
      .findOneAndUpdate(
        this.scope(tenant, condition),
        {
          $inc: {
            refundedPaise: amount,
            ...(reserved ? { reservedRefundPaise: -amount } : {}),
          },
        },
        { returnDocument: 'after', session },
      )
      .lean()
      .exec();
  }
}
