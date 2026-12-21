/**
 * Contrato de los eventos tenant.* (source ctv.tenants) que consume
 * event-rule-tenants (lambda-users-products-v1) para la tabla de lectura.
 * Los tres llevan la tienda completa; el consumidor guarda la fila del dominio
 * si el evento es más nuevo (updatedAt). NO cambiar sin actualizar el consumidor.
 */
export interface TenantEventDetail {
  tenantId: string;
  domain: string;
  name: string;
  logoUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export type TenantEventType = 'tenant.created' | 'tenant.updated' | 'tenant.deleted';

export interface TenantEvent {
  detailType: TenantEventType;
  detail: TenantEventDetail;
}
