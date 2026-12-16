import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ timestamps: true, collection: 'schools' })
export class School {
  @Prop({ required: true, trim: true, maxlength: 120 })
  name!: string;

  @Prop({ required: true, default: 'Asia/Kolkata' })
  timezone!: string;

  createdAt!: Date;
  updatedAt!: Date;
}

export type SchoolDocument = HydratedDocument<School>;
export const SchoolSchema = SchemaFactory.createForClass(School);
SchoolSchema.index({ createdAt: -1, _id: -1 });
