import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema } from 'mongoose';

export enum InvoiceStatus {
  Draft = 'draft',
  Issued = 'issued',
  PartiallyPaid = 'partially_paid',
  Paid = 'paid',
  Cancelled = 'cancelled',
}

@Schema({ _id: false })
export class InvoiceLineItem {
  @Prop({ required: true, maxlength: 160 }) description!: string;
  @Prop({ required: true, min: 1, max: 100_000_000 }) amountPaise!: number;
}
const LineItemSchema = SchemaFactory.createForClass(InvoiceLineItem);

@Schema({ timestamps: true, collection: 'invoices' })
export class Invoice {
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
  studentId!: string;
  @Prop({ required: true }) studentName!: string;
  @Prop({ required: true }) className!: string;
  @Prop({ required: true }) classKey!: string;
  @Prop({ type: [LineItemSchema], required: true })
  lineItems!: InvoiceLineItem[];
  @Prop({ required: true, min: 1, max: 100_000_000 }) totalPaise!: number;
  @Prop({ required: true, default: 0, min: 0 }) paidPaise!: number;
  @Prop({ required: true, default: false }) capturedEver!: boolean;
  @Prop({
    required: true,
    enum: Object.values(InvoiceStatus),
    default: InvoiceStatus.Draft,
  })
  status!: InvoiceStatus;
  // A school-local calendar date, ordered lexicographically.
  @Prop({ required: true }) dueDate!: string;
  @Prop({ type: MongooseSchema.Types.ObjectId, default: null })
  activeOrderId?: string | null;
  @Prop() issuedAt?: Date;
  @Prop() cancelledAt?: Date;
  createdAt!: Date;
  updatedAt!: Date;
}

export const InvoiceSchema = SchemaFactory.createForClass(Invoice);
InvoiceSchema.index({ schoolId: 1, createdAt: -1, _id: -1 });
InvoiceSchema.index({ schoolId: 1, status: 1, createdAt: -1, _id: -1 });
InvoiceSchema.index({ schoolId: 1, classKey: 1, createdAt: -1, _id: -1 });
InvoiceSchema.index({ schoolId: 1, studentId: 1, createdAt: -1, _id: -1 });
InvoiceSchema.index({ schoolId: 1, status: 1, dueDate: 1 });
