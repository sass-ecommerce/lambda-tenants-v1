import type { DynamoDBRecord } from 'aws-lambda';
import { fromStreamImage } from '../../data/tenants.table';
import type { Tenant } from '../../models/tenant';
import type { TenantEvent, TenantEventType } from '../../models/tenant-event';

const event = (
  detailType: TenantEventType,
  tenant: Tenant,
  updatedAt = tenant.updatedAt,
): TenantEvent => ({
  detailType,
  detail: {
    tenantId: tenant.tenantId,
    domain: tenant.domain,
    name: tenant.name,
    logoUrl: tenant.logoUrl,
    createdAt: tenant.createdAt,
    updatedAt,
  },
});

/**
 * Traduce un cambio de una tienda (ítem PROFILE) al evento de dominio:
 *   alta de una tienda activa           → tenant.created
 *   cambio de una activa                → tenant.updated
 *   se marca deletedAt (compensación)   → tenant.deleted
 *   se quita deletedAt                  → tenant.created
 *   se elimina el ítem activo           → tenant.deleted
 * null si no hay nada que publicar: altas de tiendas ya borradas (carga
 * inicial) o escrituras sin cambios.
 */
export const toTenantEvent = (record: DynamoDBRecord): TenantEvent | null => {
  const before = fromStreamImage(record.dynamodb?.OldImage);
  const after = fromStreamImage(record.dynamodb?.NewImage);

  switch (record.eventName) {
    case 'INSERT':
      return after && !after.deletedAt ? event('tenant.created', after) : null;

    case 'MODIFY': {
      if (!before || !after) return null;
      if (!before.deletedAt && after.deletedAt) return event('tenant.deleted', after);
      if (before.deletedAt && !after.deletedAt) return event('tenant.created', after);
      if (after.deletedAt) return null;
      const changed =
        before.name !== after.name ||
        before.logoUrl !== after.logoUrl ||
        before.updatedAt !== after.updatedAt;
      return changed ? event('tenant.updated', after) : null;
    }

    case 'REMOVE':
      // No se eliminan tiendas desde el código; si alguien lo hace a mano, la
      // lectura deja de resolver el dominio (updatedAt = ahora, gana al alta).
      return before && !before.deletedAt
        ? event('tenant.deleted', before, new Date().toISOString())
        : null;

    default:
      return null;
  }
};
