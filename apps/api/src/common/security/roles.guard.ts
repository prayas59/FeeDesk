import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SecuredRequest } from './request.interface';
import { UserRole } from './role.enum';
import {
  AUTHENTICATED_ROUTE,
  PUBLIC_ROUTE,
  REQUIRED_ROLES,
} from './security.decorators';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<UserRole[]>(REQUIRED_ROLES, [
      context.getHandler(),
      context.getClass(),
    ]);
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, targets))
      return true;
    if (!roles?.length) {
      if (
        this.reflector.getAllAndOverride<boolean>(AUTHENTICATED_ROUTE, targets)
      )
        return true;
      throw new ForbiddenException('Route permissions are not configured');
    }
    const principal = context
      .switchToHttp()
      .getRequest<SecuredRequest>().principal;
    if (!principal || !roles.includes(principal.role))
      throw new ForbiddenException('Insufficient permissions');
    return true;
  }
}
