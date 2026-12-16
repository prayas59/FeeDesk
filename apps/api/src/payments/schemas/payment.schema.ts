import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema } from 'mongoose';

export enum PaymentDisposition {
  Invoice = 'invoice',
  Suspense = 'needs_refund',
}

@Schema({ timestamps: true, collection: 'payments' })
export class Payment {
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
  orderId!: string;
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
    required: true,
    min: 1,
    immutable: true,
    validate: Number.isSafeInteger,
  })
  capturedPaise!: number;
  @Prop({ required: true, default: 0, min: 0, validate: Number.isSafeInteger })
  refundedPaise!: number;
  @Prop({ required: true, default: 0, min: 0, validate: Number.isSafeInteger })
  reservedRefundPaise!: number;
  @Prop({
    required: true,
    enum: Object.values(PaymentDisposition),
    immutable: true,
  })
  disposition!: PaymentDisposition;
  @Prop({ required: true, immutable: true }) capturedAt!: Date;
  createdAt!: Date;
  updatedAt!: Date;
}
export const PaymentSchema = SchemaFactory.createForClass(Payment);
PaymentSchema.index({ orderId: 1 }, { unique: true });
PaymentSchema.index({ schoolId: 1, invoiceId: 1, createdAt: -1, _id: -1 });
PaymentSchema.index({ schoolId: 1, disposition: 1, createdAt: -1, _id: -1 });

PaymentSchema.index({ schoolId: 1, studentId: 1, createdAt: -1, _id: -1 });
