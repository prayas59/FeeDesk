import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { timingSafeEqual } from 'node:crypto';
import { SecuredRequest } from '../../common/security/request.interface';
import {
  ALLOW_PASSWORD_CHANGE,
  PUBLIC_ROUTE,
} from '../../common/security/security.decorators';
import { AppEnvironment } from '../../config/environment';
import { AuthService } from '../services/auth.service';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
    private readonly config: ConfigService<AppEnvironment, true>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, targets))
      return true;
    const request = context.switchToHttp().getRequest<SecuredRequest>();
    const authorization = request.header('authorization');
    let token: string | undefined;
    if (authorization !== undefined) {
      const match = /^Bearer ([^\s]+)$/i.exec(authorization);
      if (!match)
        throw new UnauthorizedException('Invalid authorization header');
      token = match[1];
    } else {
      token =
        typeof request.cookies?.feedesk_session === 'string'
          ? request.cookies.feedesk_session
          : undefined;
      if (token && !['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
        const cookie = request.cookies?.feedesk_csrf;
        const header = request.header('X-CSRF-Token');
        const origin = request.header('origin');
        if (
          origin !== this.config.get('WEB_ORIGIN', { infer: true }) ||
          typeof cookie !== 'string' ||
          !header ||
          !this.equal(cookie, header)
        ) {
          throw new ForbiddenException('Invalid CSRF token');
        }
      }
    }
    if (!token) throw new UnauthorizedException('Authentication required');
    request.principal = await this.auth.authenticate(token);
    if (
      request.principal.mustChangePassword &&
      !this.reflector.getAllAndOverride<boolean>(ALLOW_PASSWORD_CHANGE, targets)
    ) {
      throw new ForbiddenException('Password change required');
    }
    return true;
  }

  private equal(left: string, right: string): boolean {
    const a = Buffer.from(left);
    const b = Buffer.from(right);
    return a.length === b.length && timingSafeEqual(a, b);
  }
}
