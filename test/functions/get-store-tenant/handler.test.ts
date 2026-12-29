import type { APIGatewayProxyEvent } from 'aws-lambda';
import { storeTenantsReader } from '../../../src/data/store-tenants.reader';
import { handler } from '../../../src/functions/get-store-tenant';
import { parse, silenceConsole } from '../../support/mocks';

jest.mock('../../../src/data/store-tenants.reader', () => ({
  storeTenantsReader: { findByDomain: jest.fn() },
}));

const reader = jest.mocked(storeTenantsReader);
const tenant = { tenantId: 't1', name: 'Café', logoUrl: null };

/** Sin contexto de authorizer: la ruta es pública. */
const get = async (query: Record<string, string> | null) =>
  parse(
    await handler({
      httpMethod: 'GET',
      queryStringParameters: query,
      requestContext: {},
    } as unknown as APIGatewayProxyEvent),
  );

beforeEach(() => {
  jest.resetAllMocks();
  silenceConsole();
  reader.findByDomain.mockResolvedValue(tenant);
});

it('responde sin token y normaliza el dominio como Nest', async () => {
  expect(await get({ domain: '  Café-Ñandú 2 ' })).toEqual({
    status: 200,
    body: { code: 200, message: 'Tenant retrieved successfully', data: tenant },
  });
  expect(reader.findByDomain).toHaveBeenCalledWith('cafe-nandu2');
});

it('dominio inexistente → 404 código 10', async () => {
  reader.findByDomain.mockResolvedValue(null);
  expect(await get({ domain: 'nada' })).toEqual({
    status: 404,
    body: { code: 10, message: "Tenant 'nada' not found", errors: null },
  });
});

it.each([null, { domain: '' }, { domain: '¿?' }])(
  '%j → 400 sin consultar la tabla',
  async (query) => {
    expect((await get(query)).status).toBe(400);
    expect(reader.findByDomain).not.toHaveBeenCalled();
  },
);

it('un parámetro extra no rompe la visita', async () => {
  expect((await get({ domain: 'cafe', utm: 'x' })).status).toBe(200);
});
