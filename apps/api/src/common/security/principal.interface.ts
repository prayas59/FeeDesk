import { UserRole } from './role.enum';

export interface Principal {
  userId: string;
  email: string;
  role: UserRole;
  schoolId?: string;
  mustChangePassword: boolean;
}

export interface TenantContext {
  schoolId: string;
  actorId: string;
  role: UserRole.SchoolAdmin | UserRole.Parent;
}
