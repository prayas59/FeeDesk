import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection, mongo } from 'mongoose';
import { PasswordService } from '../auth/services/password.service';
import { AuditService } from '../audit/audit.service';
import { TenantContext } from '../common/security/principal.interface';
import { UserRole } from '../common/security/role.enum';
import { IdentityRepository } from '../users/repositories/identity.repository';
import { ResetAdminPasswordDto } from './dto/reset-admin-password.dto';
import { CreateSchoolDto } from './dto/create-school.dto';
import {
  SchoolListQueryDto,
  SchoolResponseDto,
} from './dto/school-response.dto';
import { SchoolRepository } from './repositories/school.repository';

@Injectable()
export class SchoolsService {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    private readonly schools: SchoolRepository,
    private readonly identities: IdentityRepository,
    private readonly passwords: PasswordService,
    private readonly audit: AuditService,
  ) {}

  async create(dto: CreateSchoolDto, actorId: string) {
    const passwordHash = await this.passwords.hash(dto.admin.password);
    try {
      return await this.connection.transaction(
        async (session) => {
          const [school] = await this.schools.create(
            dto.name,
            dto.timezone ?? 'Asia/Kolkata',
            session,
          );
          if (!school) throw new Error('School creation failed');
          const schoolId = school._id.toString();
          const [admin] = await this.identities.create(
            {
              name:
                dto.admin.name ?? dto.admin.email.split('@')[0]!.slice(0, 120),
              normalizedEmail: dto.admin.email,
              passwordHash,
              role: UserRole.SchoolAdmin,
              schoolId: school._id,
              mustChangePassword: true,
            },
            session,
          );
          if (!admin) throw new Error('Admin creation failed');
          await this.audit.schoolCreated(schoolId, actorId, session);
          return { ...this.response(school), adminId: admin._id.toString() };
        },
        { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } },
      );
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) {
        throw new ConflictException('Email is already in use');
      }
      throw error;
    }
  }

  async list(query: SchoolListQueryDto) {
    let filter = {};
    if (query.cursor) {
      const cursor = this.decodeCursor(query.cursor);
      filter = {
        $or: [
          { createdAt: { $lt: cursor.date } },
          { createdAt: cursor.date, _id: { $lt: cursor.id } },
        ],
      };
    }
    const records = await this.schools.listForPlatform(filter, query.limit + 1);
    const hasMore = records.length > query.limit;
    const page = records.slice(0, query.limit);
    const last = page.at(-1);
    return {
      items: page.map((school) => this.response(school)),
      nextCursor:
        hasMore && last
          ? Buffer.from(
              JSON.stringify({
                date: last.createdAt.toISOString(),
                id: last._id.toString(),
              }),
            ).toString('base64url')
          : null,
    };
  }

  async detail(id: string) {
    const school = await this.schools.findForPlatform(id);
    if (!school) throw new NotFoundException('Resource not found');
    const admins = await this.identities.schoolAdmins(id);
    return {
      ...this.response(school),
      admins: admins.map((admin) => ({
        id: String(admin._id),
        name: admin.name,
        email: admin.normalizedEmail,
        active: admin.active,
        mustChangePassword: admin.mustChangePassword,
      })),
    };
  }

  async resetAdmin(
    schoolId: string,
    adminId: string,
    actorId: string,
    dto: ResetAdminPasswordDto,
  ) {
    const actor = await this.identities.findById(actorId);
    if (
      !actor?.active ||
      actor.role !== UserRole.PlatformAdmin ||
      actor.schoolId ||
      !(await this.passwords.verify(dto.currentPassword, actor.passwordHash))
    ) {
      throw new ForbiddenException('Invalid platform password');
    }
    if (!(await this.schools.findForPlatform(schoolId)))
      throw new NotFoundException('Resource not found');
    const hash = await this.passwords.hash(dto.temporaryPassword);
    await this.connection.transaction(
      async (session) => {
        const admin = await this.identities.resetSchoolAdmin(
          schoolId,
          adminId,
          hash,
          session,
        );
        if (!admin) throw new NotFoundException('Resource not found');
        await this.audit.platformResetSchoolAdmin(
          schoolId,
          actorId,
          adminId,
          session,
        );
      },
      { writeConcern: { w: 'majority' } },
    );
    return { reset: true };
  }

  async own(tenant: TenantContext): Promise<SchoolResponseDto> {
    const school = await this.schools.findOwn(tenant);
    if (!school) throw new NotFoundException('Resource not found');
    return this.response(school);
  }

  private response(school: {
    _id: unknown;
    name: string;
    timezone: string;
    createdAt: Date;
  }): SchoolResponseDto {
    return {
      id: String(school._id),
      name: school.name,
      timezone: school.timezone,
      createdAt: school.createdAt,
    };
  }

  private decodeCursor(value: string): { date: Date; id: string } {
    try {
      if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error();
      const parsed = JSON.parse(
        Buffer.from(value, 'base64url').toString('utf8'),
      ) as { date: string; id: string };
      const date = new Date(parsed.date);
      if (
        !Number.isFinite(date.getTime()) ||
        date.toISOString() !== parsed.date ||
        !/^[a-f0-9]{24}$/.test(parsed.id)
      )
        throw new Error();
      return { date, id: parsed.id };
    } catch {
      throw new BadRequestException('Invalid cursor');
    }
  }
}
