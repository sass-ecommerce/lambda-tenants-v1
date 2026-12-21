import { tenantsRepo } from '../../../src/data/tenants.repository';
import { handler } from '../../../src/functions/get-my-tenant';
import {
  httpEvent,
  NO_TENANT,
  parse,
  silenceConsole,
  tenant,
  TENANT_ID,
} from '../../support/mocks';

jest.mock('../../../src/data/tenants.repository', () =>
  require('../../support/mocks').repositoryModule(),
);

const repo = jest.mocked(tenantsRepo);

beforeEach(() => {
  jest.resetAllMocks();
  silenceConsole();
});

it('devuelve id, nombre, dominio y logo', async () => {
  repo.findById.mockResolvedValue(tenant({ logoUrl: 'https://cdn/x.png' }));
  expect(parse(await handler(httpEvent()))).toEqual({
    status: 200,
    body: {
      code: 200,
      message: 'Tenant retrieved successfully',
      data: { id: TENANT_ID, name: 'Mi Tienda', domain: 'mi-tienda', logoUrl: 'https://cdn/x.png' },
    },
  });
  expect(repo.findById).toHaveBeenCalledWith(TENANT_ID);
});

it('token sin tenantId → 403 código 19', async () => {
  expect(parse(await handler(httpEvent({ authorizer: NO_TENANT })))).toEqual({
    status: 403,
    body: { code: 19, message: 'The current user has no tenant assigned', errors: null },
  });
  expect(repo.findById).not.toHaveBeenCalled();
});

it('tienda inexistente o borrada → 404 código 10', async () => {
  repo.findById.mockResolvedValue(null);
  expect(parse(await handler(httpEvent())).body).toEqual({
    code: 10,
    message: `Tenant '${TENANT_ID}' not found`,
    errors: null,
  });
  repo.findById.mockResolvedValue(tenant({ deletedAt: '2026-02-01T00:00:00.000Z' }));
  expect(parse(await handler(httpEvent())).status).toBe(404);
});

it('sin authorizer → 401', async () => {
  expect(parse(await handler(httpEvent({ authorizer: null }))).status).toBe(401);
});
