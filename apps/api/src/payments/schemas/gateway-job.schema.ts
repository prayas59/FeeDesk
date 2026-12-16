import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema } from 'mongoose';

export type JobState =
  'pending' | 'processing' | 'waiting' | 'done' | 'quarantined';

@Schema({ timestamps: true, collection: 'gateway_events' })
export class GatewayEvent {
  @Prop({ required: true, immutable: true }) eventId!: string;
  @Prop({ required: true, immutable: true }) rawBody!: string;
}
export const GatewayEventSchema = SchemaFactory.createForClass(GatewayEvent);
GatewayEventSchema.index({ eventId: 1 }, { unique: true });

@Schema({ timestamps: true, collection: 'gateway_inbox' })
export class GatewayInbox {
  createdAt!: Date;
  @Prop({ required: true, immutable: true }) eventId!: string;
  @Prop({ required: true, immutable: true }) bodyHash!: string;
  @Prop({ required: true, immutable: true }) rawBody!: string;
  @Prop({ type: MongooseSchema.Types.ObjectId, default: null }) schoolId!:
    string | null;
  @Prop({ required: true, default: 'pending' }) state!: JobState;
  @Prop({ required: true, default: Date.now }) nextAttemptAt!: Date;
  @Prop({ default: 0 }) attempts!: number;
  @Prop() leaseId?: string;
  @Prop() leaseUntil?: Date;
  @Prop() errorCode?: string;
  @Prop() completedAt?: Date;
}
export const GatewayInboxSchema = SchemaFactory.createForClass(GatewayInbox);
GatewayInboxSchema.index({ eventId: 1 }, { unique: true });
GatewayInboxSchema.index({ state: 1, nextAttemptAt: 1, leaseUntil: 1 });
GatewayInboxSchema.index({ schoolId: 1, state: 1, createdAt: -1 });

@Schema({ timestamps: true, collection: 'gateway_outbox' })
export class GatewayOutbox {
  @Prop({ required: true, immutable: true }) eventId!: string;
  @Prop({ required: true, immutable: true }) rawBody!: string;
  @Prop({ required: true, default: 1 }) copies!: number;
  @Prop({ required: true, default: 'pending' }) state!: JobState;
  @Prop({ required: true, default: Date.now }) nextAttemptAt!: Date;
  @Prop({ default: 0 }) attempts!: number;
  @Prop() leaseId?: string;
  @Prop() leaseUntil?: Date;
  @Prop() errorCode?: string;
  @Prop() completedAt?: Date;
}
export const GatewayOutboxSchema = SchemaFactory.createForClass(GatewayOutbox);
GatewayOutboxSchema.index({ state: 1, nextAttemptAt: 1, leaseUntil: 1 });
