import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';
import { PeopleController } from './people.controller';
import { PeopleService } from './people.service';
import { StudentRepository } from './repositories/student.repository';
import { Student, StudentSchema } from './schemas/student.schema';

@Module({
  imports: [
    AuthModule,
    UsersModule,
    MongooseModule.forFeature([{ name: Student.name, schema: StudentSchema }]),
  ],
  controllers: [PeopleController],
  providers: [PeopleService, StudentRepository],
  exports: [StudentRepository],
})
export class PeopleModule {}
