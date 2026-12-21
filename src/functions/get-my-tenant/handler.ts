import { tenantsRepo } from '../../data/tenants.repository';
import { isDeleted } from '../../models/tenant';
import { requireTenantId } from '../../shared/authenticated-user';
import { TenantNotFoundError } from '../../shared/errors';
import type { HttpEvent } from '../../shared/http-event';
import { HttpResult, ok, toHttpError } from '../../shared/http-response';
import { toMyTenant } from '../../shared/tenant-response';

/** GET /tenants/me: la tienda del token (claim tenantId). */
export const handler = async (event: HttpEvent): Promise<HttpResult> => {
  try {
    const tenantId = await requireTenantId(event);
    const tenant = await tenantsRepo.findById(tenantId);
    if (!tenant || isDeleted(tenant)) {
      throw new TenantNotFoundError(tenantId);
    }
    return ok('Tenant retrieved successfully', toMyTenant(tenant));
  } catch (error) {
    return toHttpError(error, 'get-my-tenant');
  }
};
