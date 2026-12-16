import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { UserRole } from '../../common/security/role.enum';

@Schema({ timestamps: true, collection: 'users' })
export class User {
  createdAt!: Date;
  updatedAt!: Date;
  @Prop({ required: true, trim: true })
  name!: string;

  @Prop({ required: true, lowercase: true, trim: true })
  normalizedEmail!: string;

  @Prop({ required: true, select: false })
  passwordHash!: string;

  @Prop({ required: true, enum: Object.values(UserRole) })
  role!: UserRole;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'School',
    required: function (this: User) {
      return this.role !== UserRole.PlatformAdmin;
    },
    validate: {
      validator: function (this: User, value: Types.ObjectId | undefined) {
        return this.role !== UserRole.PlatformAdmin || value == null;
      },
      message: 'Platform admins cannot belong to a school',
    },
  })
  schoolId?: Types.ObjectId;

  @Prop({ default: 0, min: 0 })
  sessionVersion!: number;

  @Prop({ default: true })
  mustChangePassword!: boolean;

  @Prop({ default: true })
  active!: boolean;
}

export type UserDocument = HydratedDocument<User>;
export const UserSchema = SchemaFactory.createForClass(User);
UserSchema.index({ normalizedEmail: 1 }, { unique: true });
UserSchema.index({ schoolId: 1, role: 1 });

UserSchema.index({ schoolId: 1, role: 1, createdAt: -1, _id: -1 });
