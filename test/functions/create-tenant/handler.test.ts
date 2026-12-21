import { identityProvider } from '../../../src/data/cognito.tenants';
import { CreateTenantConflictError, tenantsRepo } from '../../../src/data/tenants.repository';
import { handler } from '../../../src/functions/create-tenant';
import {
  httpEvent,
  NO_TENANT,
  NO_USER_ID,
  parse,
  silenceConsole,
  SUB,
  USER_ID,
} from '../../support/mocks';

jest.mock('../../../src/data/tenants.repository', () =>
  require('../../support/mocks').repositoryModule(),
);
jest.mock('../../../src/data/cognito.tenants', () =>
  require('../../support/mocks').identityModule(),
);

const repo = jest.mocked(tenantsRepo);
const cognito = jest.mocked(identityProvider);

const post = (body: unknown) => handler(httpEvent({ authorizer: NO_TENANT, body }));

beforeEach(() => {
  jest.resetAllMocks();
  silenceConsole();
});

it('crea la tienda con el dominio normalizado y el usuario como ADMINISTRADOR', async () => {
  const { status, body } = parse(await post({ name: ' Café Ñandú ', domain: 'Café Ñandú' }));

  expect(status).toBe(201);
  expect(body).toEqual({
    code: 201,
    message: 'Tenant created successfully',
    data: { tenantId: expect.any(String), name: 'Café Ñandú' },
  });
  const [tenant, owner] = repo.create.mock.calls[0];
  expect(tenant).toMatchObject({
    tenantId: body.data.tenantId,
    name: 'Café Ñandú',
    domain: 'cafenandu',
    logoKey: null,
    logoUrl: null,
  });
  expect(tenant.updatedAt).toBe(tenant.createdAt);
  expect(owner).toEqual({
    tenantId: tenant.tenantId,
    userId: USER_ID,
    role: 'ADMINISTRADOR',
    createdAt: tenant.createdAt,
  });
  expect(cognito.setTenantId).toHaveBeenCalledWith(SUB, tenant.tenantId);
});

it.each([
  ['DOMAIN_TAKEN', 409, 15, "Domain 'mi-tienda' is already in use"],
  ['USER_HAS_TENANT', 409, 21, 'The current user already has a tenant'],
  ['OWNER_NOT_FOUND', 404, 16, `User with Cognito ID '${USER_ID}' not found`],
] as const)('%s → %i código %i', async (reason, status, code, message) => {
  repo.create.mockRejectedValue(new CreateTenantConflictError(reason));
  expect(parse(await post({ name: 'Mi Tienda', domain: 'mi-tienda' }))).toEqual({
    status,
    body: { code, message, errors: null },
  });
  expect(cognito.setTenantId).not.toHaveBeenCalled();
});

it('falla Cognito → deshace la tienda y responde 500', async () => {
  cognito.setTenantId.mockRejectedValue(new Error('boom'));
  expect(parse(await post({ name: 'Mi Tienda', domain: 'mi-tienda' })).status).toBe(500);
  const [tenant, owner] = repo.create.mock.calls[0];
  expect(repo.undoCreate).toHaveBeenCalledWith(tenant, owner, expect.any(String));
});

it('body inválido → 400 con los mensajes de class-validator', async () => {
  const { status, body } = parse(await post({ name: '  ', domain: '¿?', x: 1 }));
  expect(status).toBe(400);
  expect(body.errors).toEqual([
    'property x should not exist',
    'name should not be empty',
    'domain should not be empty',
    'domain solo puede contener letras minúsculas, números y guiones',
  ]);
  expect(parse(await post({ name: 'A' })).body.errors).toEqual(['domain must be a string']);
  expect(repo.create).not.toHaveBeenCalled();
});

it('token sin id → 404 código 16 sin escribir', async () => {
  const result = parse(
    await handler(httpEvent({ authorizer: NO_USER_ID, body: { name: 'A', domain: 'a' } })),
  );
  expect(result.status).toBe(404);
  expect(result.body.code).toBe(16);
  expect(repo.create).not.toHaveBeenCalled();
});
