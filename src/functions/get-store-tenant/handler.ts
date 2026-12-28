import { storeTenantsReader } from '../../data/store-tenants.reader';
import { normalizeDomain } from '../../shared/domain';
import { TenantNotFoundError, ValidationError } from '../../shared/errors';
import { HttpEvent } from '../../shared/http-event';
import { HttpResult, ok, toHttpError } from '../../shared/http-response';

/**
 * GET /store/tenants/by-domain (pública): la tienda de un subdominio, con su
 * nombre y logo. customer-web la llama en cada visita, por eso no usa zod
 * (bundle más chico). Mismo contrato que tenía Nest.
 */
export const handler = async (event: HttpEvent): Promise<HttpResult> => {
  try {
    const domain = normalizeDomain(event.queryStringParameters?.domain ?? '');
    if (!domain) {
      throw new ValidationError(['domain should not be empty']);
    }

    const tenant = await storeTenantsReader.findByDomain(domain);
    if (!tenant) {
      throw new TenantNotFoundError(domain);
    }
    return ok('Tenant retrieved successfully', tenant);
  } catch (error) {
    return toHttpError(error, 'get-store-tenant');
  }
};
