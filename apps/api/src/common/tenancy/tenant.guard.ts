import {
  CanActivate,
  ExecutionContext,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SecuredRequest } from '../security/request.interface';
import { PUBLIC_ROUTE, SKIP_TENANT } from '../security/security.decorators';
import { UserRole } from '../security/role.enum';

@Injectable()
export class TenantGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (
      this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, targets) ||
      this.reflector.getAllAndOverride<boolean>(SKIP_TENANT, targets)
    )
      return true;

    const request = context.switchToHttp().getRequest<SecuredRequest>();
    const principal = request.principal;
    if (!principal || principal.role === UserRole.PlatformAdmin) return true;
    const schoolId = request.header('X-School-Id');
    if (!principal.schoolId || schoolId !== principal.schoolId) {
      throw new NotFoundException('Resource not found');
    }
    request.tenant = {
      schoolId: principal.schoolId,
      actorId: principal.userId,
      role: principal.role,
    };
    return true;
  }
}
