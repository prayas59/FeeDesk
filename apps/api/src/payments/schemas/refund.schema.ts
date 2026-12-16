import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema } from 'mongoose';

export enum RefundState {
  Pending = 'pending',
  Processed = 'processed',
  Failed = 'failed',
}

@Schema({ timestamps: true, collection: 'refunds' })
export class Refund {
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
  paymentId!: string;
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    required: true,
    immutable: true,
  })
  invoiceId!: string;
  @Prop({ type: MongooseSchema.Types.ObjectId, immutable: true, default: null })
  actorId!: string | null;
  @Prop({
    required: true,
    min: 1,
    immutable: true,
    validate: Number.isSafeInteger,
  })
  amountPaise!: number;
  @Prop({ required: true, maxlength: 500, immutable: true }) reason!: string;
  @Prop({ required: true, immutable: true }) gatewayEventId!: string;
  @Prop({
    required: true,
    enum: Object.values(RefundState),
    default: RefundState.Pending,
  })
  state!: RefundState;
  @Prop({ immutable: true }) requestHash?: string;
  @Prop() processedAt?: Date;
  createdAt!: Date;
  updatedAt!: Date;
}
export const RefundSchema = SchemaFactory.createForClass(Refund);
RefundSchema.index({ gatewayEventId: 1 }, { unique: true });
RefundSchema.index({ schoolId: 1, paymentId: 1, createdAt: -1, _id: -1 });
