import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema } from 'mongoose';

export enum LedgerKind {
  Capture = 'capture',
  Refund = 'refund',
  SuspenseCapture = 'suspense_capture',
  SuspenseRefund = 'suspense_refund',
}

@Schema({
  timestamps: { createdAt: true, updatedAt: false },
  collection: 'ledger',
})
export class LedgerEntry {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    required: true,
    immutable: true,
  })
  schoolId!: string;
  @Prop({ type: MongooseSchema.Types.ObjectId, immutable: true, default: null })
  invoiceId!: string | null;
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    required: true,
    immutable: true,
  })
  paymentId!: string;
  @Prop({ type: MongooseSchema.Types.ObjectId, immutable: true, default: null })
  refundId!: string | null;
  @Prop({ required: true, enum: Object.values(LedgerKind), immutable: true })
  kind!: LedgerKind;
  @Prop({ required: true, immutable: true, validate: Number.isSafeInteger })
  signedPaise!: number;
  @Prop({ type: String, immutable: true, default: null }) classKey!:
    string | null;
  @Prop({ type: String, immutable: true, default: null }) className!:
    string | null;
  @Prop({ required: true, immutable: true }) sourceKey!: string;
  @Prop({ required: true, immutable: true }) occurredAt!: Date;
  createdAt!: Date;
}

export const LedgerEntrySchema = SchemaFactory.createForClass(LedgerEntry);
LedgerEntrySchema.index({ sourceKey: 1 }, { unique: true });
LedgerEntrySchema.index({ schoolId: 1, invoiceId: 1, occurredAt: 1, _id: 1 });
LedgerEntrySchema.index({ schoolId: 1, occurredAt: -1, _id: -1 });
