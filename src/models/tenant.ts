/** Rol del dueño de la tienda (el mismo nombre que la tabla roles de Postgres). */
export const ADMIN_ROLE = 'ADMINISTRADOR';

export interface Tenant {
  tenantId: string;
  name: string;
  domain: string;
  logoKey: string | null;
  logoUrl: string | null;
  createdAt: string;
  updatedAt: string;
  /** Solo si la tienda está borrada (hoy, solo al deshacer una creación fallida). */
  deletedAt?: string;
}

/** Usuario de una tienda con su rol. Un usuario tiene como máximo una tienda. */
export interface Membership {
  tenantId: string;
  userId: string;
  role: string;
  createdAt: string;
}

/** Respuesta de GET/PATCH /tenants/me (toMyTenant de Nest). */
export interface MyTenantResponse {
  id: string;
  name: string;
  domain: string;
  logoUrl: string | null;
}

/** Respuesta de GET /tenants/onboarding (OnboardingStatus de Nest). */
export interface OnboardingStatus {
  createTenant: {
    completed: boolean;
    tenant: { id: string; name: string; domain: string; createdAt: string } | null;
  };
}

export const isDeleted = (tenant: Tenant): boolean => Boolean(tenant.deletedAt);
