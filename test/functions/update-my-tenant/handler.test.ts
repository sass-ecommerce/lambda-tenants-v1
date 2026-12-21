import { TenantConflictError, tenantsRepo } from '../../../src/data/tenants.repository';
import { handler } from '../../../src/functions/update-my-tenant';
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
  repo.findById.mockResolvedValue(tenant());
  repo.updateLogo.mockImplementation(async (current, logo, updatedAt) => ({
    ...current,
    ...(logo ?? {}),
    updatedAt,
  }));
});

it('pone el logo con la URL de CloudFront', async () => {
  const key = `${TENANT_ID}/stores/logo nuevo.png`;
  const { status, body } = parse(await handler(httpEvent({ body: { logoKey: key } })));

  expect(status).toBe(200);
  expect(body.message).toBe('Tenant updated successfully');
  expect(body.data.logoUrl).toBe(`https://cdn.example.net/${TENANT_ID}/stores/logo%20nuevo.png`);
  expect(repo.updateLogo).toHaveBeenCalledWith(
    tenant(),
    { logoKey: key, logoUrl: body.data.logoUrl },
    expect.any(String),
  );
});

it('logoKey null quita el logo', async () => {
  repo.findById.mockResolvedValue(tenant({ logoKey: 'k', logoUrl: 'u' }));
  const { body } = parse(await handler(httpEvent({ body: { logoKey: null } })));
  expect(body.data.logoUrl).toBeNull();
  expect(repo.updateLogo.mock.calls[0][1]).toEqual({ logoKey: null, logoUrl: null });
});

it('sin logoKey solo cambia updatedAt, como Nest', async () => {
  await handler(httpEvent({ body: {} }));
  expect(repo.updateLogo.mock.calls[0][1]).toBeNull();
});

it('key de otra tienda → 400 código 18', async () => {
  const key = 'otra-tienda/stores/logo.png';
  expect(parse(await handler(httpEvent({ body: { logoKey: key } })))).toEqual({
    status: 400,
    body: { code: 18, message: `Logo key '${key}' does not belong to this tenant`, errors: null },
  });
  expect(repo.updateLogo).not.toHaveBeenCalled();
});

it('key de otra carpeta de la misma tienda → 400', async () => {
  expect(
    parse(await handler(httpEvent({ body: { logoKey: `${TENANT_ID}/products/a.png` } }))).body.code,
  ).toBe(18);
});

it('body inválido → 400 con los mensajes de class-validator', async () => {
  const { body } = parse(await handler(httpEvent({ body: { logoKey: 5, name: 'x' } })));
  expect(body.errors).toEqual(['property name should not exist', 'logoKey must be a string']);
});

it('sin tienda en el token → 403; tienda borrada en paralelo → 404', async () => {
  expect(parse(await handler(httpEvent({ authorizer: NO_TENANT, body: {} }))).status).toBe(403);
  repo.updateLogo.mockRejectedValue(new TenantConflictError(TENANT_ID));
  expect(parse(await handler(httpEvent({ body: {} }))).status).toBe(404);
});
