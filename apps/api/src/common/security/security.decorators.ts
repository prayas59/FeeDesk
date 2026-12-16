import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import { Principal, TenantContext } from './principal.interface';
import { SecuredRequest } from './request.interface';
import { UserRole } from './role.enum';

export const PUBLIC_ROUTE = 'security:public';
export const ALLOW_PASSWORD_CHANGE = 'security:allow-password-change';
export const SKIP_TENANT = 'security:skip-tenant';
export const REQUIRED_ROLES = 'security:roles';
export const AUTHENTICATED_ROUTE = 'security:authenticated';

export const Authenticated = () => SetMetadata(AUTHENTICATED_ROUTE, true);
export const Public = () => SetMetadata(PUBLIC_ROUTE, true);
export const AllowPasswordChange = () =>
  SetMetadata(ALLOW_PASSWORD_CHANGE, true);
export const SkipTenant = () => SetMetadata(SKIP_TENANT, true);
export const Roles = (...roles: UserRole[]) =>
  SetMetadata(REQUIRED_ROLES, roles);

export const CurrentPrincipal = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Principal =>
    context.switchToHttp().getRequest<SecuredRequest>().principal!,
);

export const CurrentTenant = createParamDecorator(
  (_data: unknown, context: ExecutionContext): TenantContext =>
    context.switchToHttp().getRequest<SecuredRequest>().tenant!,
);
