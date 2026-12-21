import { randomUUID } from 'node:crypto';
import { identityProvider } from '../../data/cognito.tenants';
import { CreateTenantConflictError, tenantsRepo } from '../../data/tenants.repository';
import { ADMIN_ROLE, Membership, Tenant } from '../../models/tenant';
import { requireUser } from '../../shared/authenticated-user';
import {
  DomainAlreadyExistsError,
  TenantOwnerNotFoundError,
  UserAlreadyHasTenantError,
} from '../../shared/errors';
import { getJsonBody, HttpEvent } from '../../shared/http-event';
import { created, HttpResult, toHttpError } from '../../shared/http-response';
import { parseBody } from '../../shared/validation';
import { createTenantSchema } from './schema';

/**
 * POST /tenants: crea la tienda del usuario, que queda como ADMINISTRADOR.
 *
 * 1. Una transacción guarda la tienda, la reserva del dominio, el miembro y la
 *    tienda del usuario, y comprueba que el usuario exista en users-write.
 *    Dominio tomado → 409 (15); usuario con tienda → 409 (21); sin usuario → 404 (16).
 * 2. custom:tenantId en Cognito (el pre-token lo pone en el claim tenantId).
 *    Si falla, se deshace el paso 1 y responde 500: el usuario puede reintentar.
 */
export const handler = async (event: HttpEvent): Promise<HttpResult> => {
  try {
    const { sub, userId } = await requireUser(event);
    const input = parseBody(createTenantSchema, getJsonBody(event));

    const now = new Date().toISOString();
    const tenant: Tenant = {
      tenantId: randomUUID(),
      name: input.name,
      domain: input.domain,
      logoKey: null,
      logoUrl: null,
      createdAt: now,
      updatedAt: now,
    };
    const owner: Membership = {
      tenantId: tenant.tenantId,
      userId,
      role: ADMIN_ROLE,
      createdAt: now,
    };

    try {
      await tenantsRepo.create(tenant, owner);
    } catch (error) {
      if (error instanceof CreateTenantConflictError) {
        if (error.reason === 'DOMAIN_TAKEN') throw new DomainAlreadyExistsError(tenant.domain);
        if (error.reason === 'USER_HAS_TENANT') throw new UserAlreadyHasTenantError();
        throw new TenantOwnerNotFoundError(userId);
      }
      throw error;
    }

    try {
      await identityProvider.setTenantId(sub, tenant.tenantId);
    } catch (error) {
      try {
        await tenantsRepo.undoCreate(tenant, owner, new Date().toISOString());
      } catch (undoError) {
        console.error(
          `[create-tenant] no se pudo deshacer la tienda ${tenant.tenantId}; revisar a mano`,
          undoError,
        );
      }
      throw error;
    }

    console.log(JSON.stringify({ message: 'tenant created', tenantId: tenant.tenantId, userId }));
    return created('Tenant created successfully', { tenantId: tenant.tenantId, name: tenant.name });
  } catch (error) {
    return toHttpError(error, 'create-tenant');
  }
};
