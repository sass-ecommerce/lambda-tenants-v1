import { tenantsRepo } from '../../data/tenants.repository';
import { isDeleted, OnboardingStatus, Tenant } from '../../models/tenant';
import { getAuthenticatedUser } from '../../shared/authenticated-user';
import type { HttpEvent } from '../../shared/http-event';
import { HttpResult, ok, toHttpError } from '../../shared/http-response';

const status = (tenant: Tenant | null): OnboardingStatus => ({
  createTenant: {
    completed: tenant !== null,
    tenant: tenant
      ? {
          id: tenant.tenantId,
          name: tenant.name,
          domain: tenant.domain,
          createdAt: tenant.createdAt,
        }
      : null,
  },
});

/**
 * GET /tenants/onboarding: si el usuario ya creó su tienda. Se consulta la
 * tabla y no el token: justo después de crearla el token todavía no trae
 * tenantId. Un token sin id (usuario aún no sincronizado) no tiene tienda.
 */
export const handler = async (event: HttpEvent): Promise<HttpResult> => {
  try {
    const { userId } = await getAuthenticatedUser(event);
    const tenantId = userId ? await tenantsRepo.findTenantIdByUser(userId) : null;
    const tenant = tenantId ? await tenantsRepo.findById(tenantId) : null;

    return ok(
      'Onboarding status retrieved successfully',
      status(tenant && !isDeleted(tenant) ? tenant : null),
    );
  } catch (error) {
    return toHttpError(error, 'get-onboarding');
  }
};
