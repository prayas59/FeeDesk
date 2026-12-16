import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, Types } from 'mongoose';

@Schema({ timestamps: true, collection: 'students' })
export class Student {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    required: true,
    immutable: true,
  })
  schoolId!: string;

  @Prop({ required: true, trim: true, maxlength: 120 })
  name!: string;

  @Prop({ required: true, maxlength: 80 })
  className!: string;

  @Prop({ required: true })
  classKey!: string;

  @Prop({ required: true, maxlength: 40 })
  rollNumber!: string;

  @Prop({ required: true })
  rollKey!: string;

  @Prop({
    type: [{ type: MongooseSchema.Types.ObjectId, ref: 'User' }],
    default: [],
    validate: {
      validator: (ids: Types.ObjectId[]) =>
        ids.length <= 2 && new Set(ids.map(String)).size === ids.length,
    },
  })
  parentIds!: string[];

  createdAt!: Date;
  updatedAt!: Date;
}

export const StudentSchema = SchemaFactory.createForClass(Student);
StudentSchema.index({ schoolId: 1, rollKey: 1 }, { unique: true });
StudentSchema.index({ schoolId: 1, createdAt: -1, _id: -1 });
StudentSchema.index({ schoolId: 1, parentIds: 1 });
