import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { TenantRepository } from '../../common/tenancy/tenant.repository';
import { TenantContext } from '../../common/security/principal.interface';
import { Student } from '../schemas/student.schema';

@Injectable()
export class StudentRepository extends TenantRepository<Student> {
  constructor(@InjectModel(Student.name) model: Model<Student>) {
    super(model);
  }

  async linkedIds(tenant: TenantContext): Promise<string[]> {
    const rows = await this.model
      .find(this.scope(tenant, { parentIds: tenant.actorId }))
      .select('_id')
      .lean()
      .exec();
    return rows.map((row) => String(row._id)).sort();
  }
}
