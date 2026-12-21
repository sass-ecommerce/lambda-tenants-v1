import type { AttributeValue } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import type { Membership, Tenant } from '../models/tenant';

/**
 * Formato de ctv-tbl-tenants-write-<env> (claves genéricas pk/sk):
 *
 *   TENANT#<tenantId>  PROFILE           la tienda (deletedAt solo si está borrada)
 *   DOMAIN#<domain>    DOMAIN            reserva del dominio → tenantId (único en todo el sistema)
 *   TENANT#<tenantId>  MEMBER#<userId>   usuario de la tienda y su rol
 *   USER#<userId>      TENANT            tienda del usuario (máximo una)
 *
 * Solo los ítems PROFILE generan eventos (filtro del stream en Terraform).
 */
export const PROFILE_SK = 'PROFILE';
export const DOMAIN_SK = 'DOMAIN';
export const USER_TENANT_SK = 'TENANT';

export const tenantPk = (tenantId: string): string => `TENANT#${tenantId}`;
export const domainPk = (domain: string): string => `DOMAIN#${domain}`;
export const userPk = (userId: string): string => `USER#${userId}`;
export const memberSk = (userId: string): string => `MEMBER#${userId}`;

export type TenantItem = Tenant & { pk: string; sk: typeof PROFILE_SK; entity: 'TENANT' };

export interface DomainItem {
  pk: string;
  sk: typeof DOMAIN_SK;
  entity: 'DOMAIN';
  domain: string;
  tenantId: string;
  createdAt: string;
}

export type MemberItem = Membership & { pk: string; sk: string; entity: 'MEMBER' };
export type UserTenantItem = Membership & {
  pk: string;
  sk: typeof USER_TENANT_SK;
  entity: 'USER_TENANT';
};

export const toTenantItem = (tenant: Tenant): TenantItem => ({
  pk: tenantPk(tenant.tenantId),
  sk: PROFILE_SK,
  entity: 'TENANT',
  ...tenant,
});

export const toDomainItem = (tenant: Tenant): DomainItem => ({
  pk: domainPk(tenant.domain),
  sk: DOMAIN_SK,
  entity: 'DOMAIN',
  domain: tenant.domain,
  tenantId: tenant.tenantId,
  createdAt: tenant.createdAt,
});

export const toMemberItem = (membership: Membership): MemberItem => ({
  pk: tenantPk(membership.tenantId),
  sk: memberSk(membership.userId),
  entity: 'MEMBER',
  ...membership,
});

export const toUserTenantItem = (membership: Membership): UserTenantItem => ({
  pk: userPk(membership.userId),
  sk: USER_TENANT_SK,
  entity: 'USER_TENANT',
  ...membership,
});

/** Ítem → Tenant. null si no es una tienda. */
export const fromTenantItem = (raw: object | undefined): Tenant | null => {
  const item = raw as Record<string, unknown> | undefined;
  if (!item || item.entity !== 'TENANT') return null;
  return {
    tenantId: item.tenantId as string,
    name: item.name as string,
    domain: item.domain as string,
    logoKey: (item.logoKey as string | null | undefined) ?? null,
    logoUrl: (item.logoUrl as string | null | undefined) ?? null,
    createdAt: item.createdAt as string,
    updatedAt: item.updatedAt as string,
    ...(item.deletedAt ? { deletedAt: item.deletedAt as string } : {}),
  };
};

/** Imagen del stream (formato AttributeValue) → Tenant. */
export const fromStreamImage = (image: unknown): Tenant | null =>
  image ? fromTenantItem(unmarshall(image as Record<string, AttributeValue>)) : null;
