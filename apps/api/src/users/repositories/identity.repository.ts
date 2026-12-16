import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model } from 'mongoose';
import { UserRole } from '../../common/security/role.enum';
import { User, UserDocument } from '../schemas/user.schema';

/** Global identity lookup is limited to authentication and platform provisioning. */
@Injectable()
export class IdentityRepository {
  constructor(@InjectModel(User.name) private readonly users: Model<User>) {}

  findByEmail(email: string): Promise<UserDocument | null> {
    return this.users
      .findOne({ normalizedEmail: email })
      .select('+passwordHash')
      .exec();
  }

  findById(id: string): Promise<UserDocument | null> {
    return this.users.findById(id).select('+passwordHash').exec();
  }

  create(
    data: Partial<User>,
    session?: ClientSession,
  ): Promise<UserDocument[]> {
    return this.users.create([data], { session });
  }

  schoolAdmins(schoolId: string) {
    return this.users
      .find({ schoolId, role: UserRole.SchoolAdmin })
      .select('name normalizedEmail active mustChangePassword')
      .lean()
      .exec();
  }

  resetSchoolAdmin(
    schoolId: string,
    id: string,
    passwordHash: string,
    session: ClientSession,
  ) {
    return this.users
      .findOneAndUpdate(
        { _id: id, schoolId, role: UserRole.SchoolAdmin, active: true },
        {
          $set: { passwordHash, mustChangePassword: true },
          $inc: { sessionVersion: 1 },
        },
        { returnDocument: 'after', session },
      )
      .select('_id')
      .lean()
      .exec();
  }

  resetPlatformAdmin(email: string, passwordHash: string) {
    return this.users
      .findOneAndUpdate(
        {
          normalizedEmail: email,
          role: UserRole.PlatformAdmin,
          schoolId: null,
          active: true,
        },
        {
          $set: { passwordHash, mustChangePassword: true },
          $inc: { sessionVersion: 1 },
        },
        { returnDocument: 'after' },
      )
      .select('_id')
      .lean()
      .exec();
  }

  async changePassword(
    id: string,
    version: number,
    passwordHash: string,
  ): Promise<UserDocument | null> {
    return this.users
      .findOneAndUpdate(
        { _id: id, sessionVersion: version, active: true },
        {
          $set: { passwordHash, mustChangePassword: false },
          $inc: { sessionVersion: 1 },
        },
        { returnDocument: 'after', runValidators: true },
      )
      .select('+passwordHash')
      .exec();
  }

  async invalidateSessions(id: string, version: number): Promise<void> {
    await this.users
      .updateOne(
        { _id: id, sessionVersion: version },
        { $inc: { sessionVersion: 1 } },
      )
      .exec();
  }
}
