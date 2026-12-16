import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema } from 'mongoose';

@Schema({
  timestamps: { createdAt: true, updatedAt: false },
  collection: 'audit',
})
export class AuditEntry {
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
  actorId!: string;

  @Prop({ required: true, immutable: true })
  action!: string;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    required: true,
    immutable: true,
  })
  entityId!: string;

  @Prop({ type: MongooseSchema.Types.Mixed, immutable: true })
  metadata?: { amountPaise?: number; reason?: string };
  createdAt!: Date;
}

export const AuditSchema = SchemaFactory.createForClass(AuditEntry);
AuditSchema.index({ schoolId: 1, createdAt: -1, _id: -1 });
