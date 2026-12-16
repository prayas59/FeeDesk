import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  ClientSession,
  Model,
  QueryFilter,
  UpdateQuery,
  Types,
} from 'mongoose';
import { TenantContext } from '../../common/security/principal.interface';
import { TenantRepository } from '../../common/tenancy/tenant.repository';
import { Invoice, InvoiceStatus } from '../schemas/invoice.schema';

@Injectable()
export class InvoiceRepository extends TenantRepository<Invoice> {
  constructor(@InjectModel(Invoice.name) model: Model<Invoice>) {
    super(model);
  }

  /** Development seed only. Existing invoices are never overwritten. */
  async seedBatch(
    tenant: TenantContext,
    rows: Array<{ id: string; invoice: Omit<Invoice, 'schoolId'> }>,
    session: ClientSession,
  ): Promise<string[]> {
    if (!tenant.schoolId || rows.length > 500)
      throw new Error('Invalid seed batch');
    const result = await this.model.bulkWrite(
      rows.map(({ id, invoice }) => ({
        updateOne: {
          filter: this.scope(tenant, { _id: new Types.ObjectId(id) }),
          update: {
            $setOnInsert: {
              ...invoice,
              _id: new Types.ObjectId(id),
              schoolId: new Types.ObjectId(tenant.schoolId),
            },
          },
          upsert: true,
          timestamps: false,
        },
      })),
      { session },
    );
    return Object.values(result.upsertedIds).map(String);
  }

  claimOrder(
    tenant: TenantContext,
    id: string,
    orderId: string,
    amount: number,
    session: ClientSession,
  ) {
    return this.model
      .findOneAndUpdate(
        this.scope(tenant, {
          _id: id,
          activeOrderId: null,
          status: { $in: [InvoiceStatus.Issued, InvoiceStatus.PartiallyPaid] },
          $expr: {
            $gte: [{ $subtract: ['$totalPaise', '$paidPaise'] }, amount],
          },
        }),
        { $set: { activeOrderId: orderId } },
        { returnDocument: 'after', updatePipeline: true, session },
      )
      .lean()
      .exec();
  }

  async releaseOrder(
    tenant: TenantContext,
    id: string,
    orderId: string,
    session: ClientSession,
  ) {
    await this.model
      .updateOne(
        this.scope(tenant, { _id: id, activeOrderId: orderId }),
        { $set: { activeOrderId: null } },
        { session },
      )
      .exec();
  }

  applyCapture(
    tenant: TenantContext,
    id: string,
    orderId: string,
    amount: number,
    session: ClientSession,
  ) {
    return this.model
      .findOneAndUpdate(
        this.scope(tenant, {
          _id: id,
          activeOrderId: orderId,
          status: { $in: [InvoiceStatus.Issued, InvoiceStatus.PartiallyPaid] },
          $expr: {
            $gte: [{ $subtract: ['$totalPaise', '$paidPaise'] }, amount],
          },
        }),
        [
          {
            $set: {
              paidPaise: { $add: ['$paidPaise', amount] },
              capturedEver: true,
              activeOrderId: null,
            },
          },
          {
            $set: {
              status: {
                $cond: [
                  { $eq: ['$paidPaise', '$totalPaise'] },
                  InvoiceStatus.Paid,
                  InvoiceStatus.PartiallyPaid,
                ],
              },
            },
          },
        ],
        { returnDocument: 'after', updatePipeline: true, session },
      )
      .lean()
      .exec();
  }

  async markCaptured(
    tenant: TenantContext,
    id: string,
    session: ClientSession,
  ) {
    await this.model
      .updateOne(
        this.scope(tenant, { _id: id }),
        { $set: { capturedEver: true } },
        { session },
      )
      .exec();
  }

  applyRefund(
    tenant: TenantContext,
    id: string,
    amount: number,
    session: ClientSession,
  ) {
    return this.model
      .findOneAndUpdate(
        this.scope(tenant, {
          _id: id,
          paidPaise: { $gte: amount },
          status: { $in: [InvoiceStatus.Paid, InvoiceStatus.PartiallyPaid] },
        }),
        [
          { $set: { paidPaise: { $subtract: ['$paidPaise', amount] } } },
          {
            $set: {
              status: {
                $cond: [
                  { $eq: ['$paidPaise', 0] },
                  InvoiceStatus.Issued,
                  InvoiceStatus.PartiallyPaid,
                ],
              },
            },
          },
        ],
        { returnDocument: 'after', updatePipeline: true, session },
      )
      .lean()
      .exec();
  }

  updateDraft(
    tenant: TenantContext,
    id: string,
    update: UpdateQuery<Invoice>,
    session: ClientSession,
  ) {
    return this.model
      .findOneAndUpdate(
        this.scope(tenant, {
          _id: id,
          status: InvoiceStatus.Draft,
        } as QueryFilter<Invoice>),
        { $set: update },
        { returnDocument: 'after', runValidators: true, session },
      )
      .lean()
      .exec();
  }

  transition(
    tenant: TenantContext,
    id: string,
    expected: InvoiceStatus,
    update: UpdateQuery<Invoice>,
    session: ClientSession,
  ) {
    const condition: QueryFilter<Invoice> = { _id: id, status: expected };
    if (expected === InvoiceStatus.Issued) {
      condition.paidPaise = 0;
      condition.capturedEver = false;
    }
    return this.model
      .findOneAndUpdate(
        this.scope(tenant, condition),
        { $set: update },
        { returnDocument: 'after', runValidators: true, session },
      )
      .lean()
      .exec();
  }
}
