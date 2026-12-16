import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { TenantRepository } from '../../common/tenancy/tenant.repository';
import { User } from '../schemas/user.schema';

type SchoolUser = Omit<User, 'schoolId'> & { schoolId: string };

// School-facing user operations must use this scoped repository.
@Injectable()
export class TenantUserRepository extends TenantRepository<SchoolUser> {
  constructor(@InjectModel(User.name) model: Model<SchoolUser>) {
    super(model);
  }
}
