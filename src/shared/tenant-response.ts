import type { MyTenantResponse, Tenant } from '../models/tenant';

/** toMyTenant de TenantsController (Nest). */
export const toMyTenant = (tenant: Tenant): MyTenantResponse => ({
  id: tenant.tenantId,
  name: tenant.name,
  domain: tenant.domain,
  logoUrl: tenant.logoUrl,
});
