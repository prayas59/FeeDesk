import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema } from 'mongoose';

export enum OrderState {
  Pending = 'pending',
  Failed = 'failed',
  Expired = 'expired',
  Cancelled = 'cancelled',
  Captured = 'captured',
}

@Schema({ timestamps: true, collection: 'payment_orders' })
export class PaymentOrder {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    required: true,
    immutable: true,
  })
  schoolId!: string;
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    required: true,
    immutable: true,
  })
  invoiceId!: string;
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    required: true,
    immutable: true,
  })
  studentId!: string;
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    required: true,
    immutable: true,
  })
  parentId!: string;
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    required: true,
    immutable: true,
  })
  paymentId!: string;
  @Prop({ required: true, min: 1, max: 100_000_000, immutable: true })
  amountPaise!: number;
  @Prop({
    required: true,
    enum: Object.values(OrderState),
    default: OrderState.Pending,
  })
  state!: OrderState;
  @Prop({ required: true, immutable: true }) expiresAt!: Date;
  createdAt!: Date;
  updatedAt!: Date;
}

export const PaymentOrderSchema = SchemaFactory.createForClass(PaymentOrder);
PaymentOrderSchema.index({ paymentId: 1 }, { unique: true });
PaymentOrderSchema.index({ state: 1, expiresAt: 1 });
PaymentOrderSchema.index({ schoolId: 1, invoiceId: 1, createdAt: -1, _id: -1 });
