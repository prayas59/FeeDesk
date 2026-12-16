import { Request } from 'express';
import { Principal, TenantContext } from './principal.interface';

export interface SecuredRequest extends Request {
  principal?: Principal;
  tenant?: TenantContext;
}
