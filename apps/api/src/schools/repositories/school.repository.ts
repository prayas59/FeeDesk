import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, QueryFilter, Model } from 'mongoose';
import { TenantContext } from '../../common/security/principal.interface';
import { School } from '../schemas/school.schema';

@Injectable()
export class SchoolRepository {
  constructor(
    @InjectModel(School.name) private readonly schools: Model<School>,
  ) {}

  create(name: string, timezone: string, session: ClientSession) {
    return this.schools.create([{ name, timezone }], { session });
  }

  listForPlatform(filter: QueryFilter<School>, limit: number) {
    return this.schools
      .find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .lean()
      .exec();
  }

  findForPlatform(id: string) {
    return this.schools.findById(id).lean().exec();
  }

  findOwn(tenant: TenantContext) {
    return this.schools.findById(tenant.schoolId).lean().exec();
  }
}
