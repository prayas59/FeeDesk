import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { IdentityRepository } from './repositories/identity.repository';
import { TenantUserRepository } from './repositories/tenant-user.repository';
import { User, UserSchema } from './schemas/user.schema';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: User.name, schema: UserSchema }]),
  ],
  providers: [IdentityRepository, TenantUserRepository],
  exports: [IdentityRepository, TenantUserRepository],
})
export class UsersModule {}
