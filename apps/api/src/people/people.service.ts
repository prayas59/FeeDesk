import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { parseStudentCsv } from './csv-import';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { mongo } from 'mongoose';
import { PasswordService } from '../auth/services/password.service';
import { TenantContext } from '../common/security/principal.interface';
import { UserRole } from '../common/security/role.enum';
import { TenantUserRepository } from '../users/repositories/tenant-user.repository';
import {
  CreateParentDto,
  CreateStudentDto,
  UpdateStudentDto,
} from './dto/people.dto';
import { StudentRepository } from './repositories/student.repository';

export const normalizeClass = (value: string) =>
  value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
const normalizeRoll = (value: string) =>
  value.normalize('NFKC').trim().toUpperCase();

@Injectable()
export class PeopleService {
  constructor(
    private readonly students: StudentRepository,
    private readonly users: TenantUserRepository,
    private readonly passwords: PasswordService,
  ) {}

  async createParent(tenant: TenantContext, dto: CreateParentDto) {
    const passwordHash = await this.passwords.hash(dto.password);
    try {
      const parent = await this.users.create(tenant, {
        name: dto.name,
        normalizedEmail: dto.email,
        passwordHash,
        role: UserRole.Parent,
        sessionVersion: 0,
        mustChangePassword: true,
        active: true,
      });
      return this.parentResponse(parent);
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) {
        throw new ConflictException('Unable to create account with this email');
      }
      throw error;
    }
  }

  async listParents(tenant: TenantContext, limit: number, cursor?: string) {
    const page = await this.users.page(
      tenant,
      { role: UserRole.Parent },
      limit,
      cursor,
    );
    return {
      items: page.items.map((parent) => this.parentResponse(parent)),
      nextCursor: page.nextCursor,
    };
  }

  async getParent(tenant: TenantContext, id: string) {
    const parent = await this.users.findById(tenant, id);
    if (!parent || parent.role !== UserRole.Parent)
      throw new NotFoundException('Resource not found');
    return this.parentResponse(parent);
  }

  async createStudent(tenant: TenantContext, dto: CreateStudentDto) {
    const parentIds = await this.validateParents(tenant, dto.parentIds ?? []);
    try {
      const student = await this.students.create(tenant, {
        name: dto.name,
        className: dto.class,
        classKey: normalizeClass(dto.class),
        rollNumber: dto.rollNumber,
        rollKey: normalizeRoll(dto.rollNumber),
        parentIds,
      });
      return this.studentResponse(student);
    } catch (error) {
      this.translateDuplicateRoll(error);
    }
  }

  async importStudents(tenant: TenantContext, csv: string) {
    const rows = parseStudentCsv(csv);
    const results: Array<{ row: number; studentId?: string; error?: string }> =
      [];
    // Bound concurrency to protect the database during a large import.
    for (let offset = 0; offset < rows.length; offset += 10) {
      const batch = rows.slice(offset, offset + 10);
      const processed = await Promise.all(
        batch.map(async (fields, index) => {
          const row = offset + index + 2;
          if (fields.length !== 3)
            return { row, error: 'Expected three columns' };
          const dto = plainToInstance(CreateStudentDto, {
            name: fields[0],
            class: fields[1],
            rollNumber: fields[2],
          });
          if (validateSync(dto).length)
            return { row, error: 'Invalid student fields' };
          try {
            const student = await this.createStudent(tenant, dto);
            return { row, studentId: student.id };
          } catch (error) {
            if (
              error instanceof ConflictException ||
              error instanceof BadRequestException
            ) {
              return { row, error: 'Duplicate roll number or invalid student' };
            }
            throw error;
          }
        }),
      );
      results.push(...processed);
    }
    return { created: results.filter((row) => row.studentId).length, results };
  }

  async listStudents(tenant: TenantContext, limit: number, cursor?: string) {
    const page = await this.students.page(tenant, {}, limit, cursor);
    return {
      items: page.items.map((student) => this.studentResponse(student)),
      nextCursor: page.nextCursor,
    };
  }

  async getStudent(tenant: TenantContext, id: string) {
    const student = await this.students.findById(tenant, id);
    if (!student) throw new NotFoundException('Resource not found');
    return this.studentResponse(student);
  }

  async updateStudent(
    tenant: TenantContext,
    id: string,
    dto: UpdateStudentDto,
  ) {
    const update: {
      name?: string;
      className?: string;
      classKey?: string;
      rollNumber?: string;
      rollKey?: string;
    } = {};
    if (dto.name != null) update.name = dto.name;
    if (dto.class != null) {
      update.className = dto.class;
      update.classKey = normalizeClass(dto.class);
    }
    if (dto.rollNumber != null) {
      update.rollNumber = dto.rollNumber;
      update.rollKey = normalizeRoll(dto.rollNumber);
    }
    try {
      const student = Object.keys(update).length
        ? await this.students.updateById(tenant, id, update)
        : await this.students.findById(tenant, id);
      if (!student) throw new NotFoundException('Resource not found');
      return this.studentResponse(student);
    } catch (error) {
      this.translateDuplicateRoll(error);
    }
  }

  async linkParents(tenant: TenantContext, id: string, ids: string[]) {
    // Check the student first so a foreign ID never reveals parent details.
    if (!(await this.students.findById(tenant, id)))
      throw new NotFoundException('Resource not found');
    const parentIds = await this.validateParents(tenant, ids);
    const student = await this.students.updateById(tenant, id, { parentIds });
    if (!student) throw new NotFoundException('Resource not found');
    return this.studentResponse(student);
  }

  private async validateParents(
    tenant: TenantContext,
    ids: string[],
  ): Promise<string[]> {
    const normalized = ids.map((id) => id.toLowerCase());
    if (
      normalized.length > 2 ||
      new Set(normalized).size !== normalized.length
    ) {
      throw new BadRequestException(
        'At most two distinct parents may be linked',
      );
    }
    if (normalized.length) {
      const parents = await this.users.find(tenant, {
        _id: { $in: normalized },
        role: UserRole.Parent,
        active: true,
      });
      if (parents.length !== normalized.length)
        throw new NotFoundException('Resource not found');
    }
    return normalized;
  }

  private translateDuplicateRoll(error: unknown): never {
    if (error instanceof mongo.MongoServerError && error.code === 11000) {
      throw new ConflictException('Roll number already exists in this school');
    }
    throw error;
  }

  private studentResponse(student: {
    _id: unknown;
    name: string;
    className: string;
    rollNumber: string;
    parentIds: unknown[];
    createdAt: Date;
  }) {
    return {
      id: String(student._id),
      name: student.name,
      class: student.className,
      rollNumber: student.rollNumber,
      parentIds: student.parentIds.map(String),
      createdAt: student.createdAt,
    };
  }

  private parentResponse(parent: {
    _id: unknown;
    name: string;
    normalizedEmail: string;
    createdAt: Date;
  }) {
    return {
      id: String(parent._id),
      name: parent.name,
      email: parent.normalizedEmail,
      createdAt: parent.createdAt,
    };
  }
}
