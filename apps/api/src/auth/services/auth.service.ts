import {
  BadRequestException,
  Injectable,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomBytes } from 'node:crypto';
import { Principal } from '../../common/security/principal.interface';
import { UserRole } from '../../common/security/role.enum';
import { IdentityRepository } from '../../users/repositories/identity.repository';
import { UserDocument } from '../../users/schemas/user.schema';
import { ChangePasswordDto } from '../dto/change-password.dto';
import { LoginDto } from '../dto/login.dto';
import { PasswordService } from './password.service';

interface JwtClaims {
  sub: string;
  role: UserRole;
  schoolId?: string;
  ver: number;
}

export const JWT_ISSUER = 'feedesk-api';
export const JWT_AUDIENCE = 'feedesk';

@Injectable()
export class AuthService implements OnModuleInit {
  private dummyHash = '';

  constructor(
    private readonly identities: IdentityRepository,
    private readonly passwords: PasswordService,
    private readonly jwt: JwtService,
  ) {}

  async onModuleInit(): Promise<void> {
    this.dummyHash = await this.passwords.hash(randomBytes(32).toString('hex'));
  }

  private principal(user: UserDocument): Principal {
    return {
      userId: user._id.toString(),
      email: user.normalizedEmail,
      role: user.role,
      schoolId: user.schoolId?.toString(),
      mustChangePassword: user.mustChangePassword,
    };
  }

  private async token(user: UserDocument): Promise<string> {
    return this.jwt.signAsync({
      sub: user._id.toString(),
      role: user.role,
      schoolId: user.schoolId?.toString(),
      ver: user.sessionVersion,
    } satisfies JwtClaims);
  }

  async login(dto: LoginDto): Promise<string> {
    const user = await this.identities.findByEmail(dto.email);
    const valid = await this.passwords.verify(
      dto.password,
      user?.passwordHash ?? this.dummyHash,
    );
    if (!user || !user.active || !valid)
      throw new UnauthorizedException('Invalid email or password');
    return this.token(user);
  }

  async authenticate(token: string): Promise<Principal> {
    let claims: JwtClaims;
    try {
      claims = await this.jwt.verifyAsync<JwtClaims>(token, {
        algorithms: ['HS256'],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired session');
    }
    if (
      !/^[a-f0-9]{24}$/i.test(claims.sub ?? '') ||
      !Number.isSafeInteger(claims.ver)
    ) {
      throw new UnauthorizedException('Invalid or expired session');
    }
    const user = await this.identities.findById(claims.sub);
    if (
      !user ||
      !user.active ||
      user.sessionVersion !== claims.ver ||
      user.role !== claims.role ||
      user.schoolId?.toString() !== claims.schoolId
    ) {
      throw new UnauthorizedException('Invalid or expired session');
    }
    return this.principal(user);
  }

  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
  ): Promise<string> {
    const user = await this.identities.findById(userId);
    if (
      !user ||
      !user.active ||
      !(await this.passwords.verify(dto.currentPassword, user.passwordHash))
    ) {
      throw new UnauthorizedException('Invalid current password');
    }
    if (dto.currentPassword === dto.newPassword)
      throw new BadRequestException('Choose a different password');
    const hash = await this.passwords.hash(dto.newPassword);
    const updated = await this.identities.changePassword(
      userId,
      user.sessionVersion,
      hash,
    );
    if (!updated) throw new UnauthorizedException('Session changed');
    return this.token(updated);
  }

  async logout(userId: string): Promise<void> {
    const user = await this.identities.findById(userId);
    if (user)
      await this.identities.invalidateSessions(userId, user.sessionVersion);
  }
}
