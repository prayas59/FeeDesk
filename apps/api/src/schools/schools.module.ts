import { ThrottlerModule } from '@nestjs/throttler';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { UsersModule } from '../users/users.module';
import { OwnSchoolController, SchoolsController } from './schools.controller';
import { SchoolsService } from './schools.service';
import { SchoolRepository } from './repositories/school.repository';
import { School, SchoolSchema } from './schemas/school.schema';

@Module({
  imports: [
    AuthModule,
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 10 }]),
    MongooseModule.forFeature([{ name: School.name, schema: SchoolSchema }]),
    UsersModule,
    AuditModule,
  ],
  controllers: [SchoolsController, OwnSchoolController],
  providers: [SchoolsService, SchoolRepository],
  exports: [SchoolsService],
})
export class SchoolsModule {}
