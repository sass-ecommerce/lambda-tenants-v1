import { TenantConflictError, tenantsRepo } from '../../data/tenants.repository';
import { isDeleted } from '../../models/tenant';
import { requireTenantId } from '../../shared/authenticated-user';
import { config } from '../../shared/config';
import { InvalidLogoKeyError, TenantNotFoundError } from '../../shared/errors';
import { getJsonBody, HttpEvent } from '../../shared/http-event';
import { HttpResult, ok, toHttpError } from '../../shared/http-response';
import { toMyTenant } from '../../shared/tenant-response';
import { parseBody } from '../../shared/validation';
import { updateMyTenantSchema } from './schema';

/** Carpeta de logos de la tienda (StorageFolder.STORES de lambda-storage-v1). */
const STORES_FOLDER = 'stores';

/** URL pública del archivo en CloudFront (igual que buildViewUrl de lambda-storage-v1). */
export const buildViewUrl = (key: string): string => {
  const path = key.replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/');
  return `${config.cloudfrontBaseUrl}/${path}`;
};

/**
 * PATCH /tenants/me: cambia el logo. La key debe venir de un presigned-upload
 * de esta misma tienda (<tenantId>/stores/...); si no, se podría apuntar el
 * logo a un archivo de otra tienda. Sin logoKey en el body solo cambia updatedAt,
 * como en Nest.
 */
export const handler = async (event: HttpEvent): Promise<HttpResult> => {
  try {
    const tenantId = await requireTenantId(event);
    const input = parseBody(updateMyTenantSchema, getJsonBody(event));

    const tenant = await tenantsRepo.findById(tenantId);
    if (!tenant || isDeleted(tenant)) {
      throw new TenantNotFoundError(tenantId);
    }

    let logo: { logoKey: string | null; logoUrl: string | null } | null = null;
    if ('logoKey' in input) {
      const logoKey = input.logoKey ?? null;
      if (logoKey && !logoKey.startsWith(`${tenantId}/${STORES_FOLDER}/`)) {
        throw new InvalidLogoKeyError(logoKey);
      }
      logo = { logoKey, logoUrl: logoKey ? buildViewUrl(logoKey) : null };
    }

    try {
      const updated = await tenantsRepo.updateLogo(tenant, logo, new Date().toISOString());
      return ok('Tenant updated successfully', toMyTenant(updated));
    } catch (error) {
      if (error instanceof TenantConflictError) {
        throw new TenantNotFoundError(tenantId);
      }
      throw error;
    }
  } catch (error) {
    return toHttpError(error, 'update-my-tenant');
  }
};
