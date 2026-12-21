import {
  fromTenantItem,
  toDomainItem,
  toMemberItem,
  toTenantItem,
  toUserTenantItem,
} from '../../src/data/tenants.table';
import { tenant, TENANT_ID, USER_ID } from '../support/mocks';

const owner = { tenantId: TENANT_ID, userId: USER_ID, role: 'ADMINISTRADOR', createdAt: 'T' };

it('formato exacto de los 4 ítems', () => {
  expect(toTenantItem(tenant())).toEqual({
    pk: `TENANT#${TENANT_ID}`,
    sk: 'PROFILE',
    entity: 'TENANT',
    ...tenant(),
  });
  expect(toDomainItem(tenant())).toEqual({
    pk: 'DOMAIN#mi-tienda',
    sk: 'DOMAIN',
    entity: 'DOMAIN',
    domain: 'mi-tienda',
    tenantId: TENANT_ID,
    createdAt: '2026-01-01T00:00:00.000Z',
  });
  expect(toMemberItem(owner)).toEqual({
    pk: `TENANT#${TENANT_ID}`,
    sk: `MEMBER#${USER_ID}`,
    entity: 'MEMBER',
    ...owner,
  });
  expect(toUserTenantItem(owner)).toEqual({
    pk: `USER#${USER_ID}`,
    sk: 'TENANT',
    entity: 'USER_TENANT',
    ...owner,
  });
});

it('ida y vuelta; solo convierte tiendas', () => {
  const deleted = tenant({ deletedAt: 'D' });
  expect(fromTenantItem(toTenantItem(deleted))).toEqual(deleted);
  expect(fromTenantItem(toTenantItem(tenant()))).toEqual(tenant());
  expect(fromTenantItem(toDomainItem(tenant()) as never)).toBeNull();
  expect(fromTenantItem(undefined)).toBeNull();
});
