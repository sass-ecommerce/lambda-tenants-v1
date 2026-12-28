import { DynamoStoreTenantsReader } from '../../src/data/store-tenants.reader';

// Ítem tal como lo guarda event-rule-tenants: el mismo de
// test/contract/read-items.ts en lambda-event-rule-v1. Si cambia allá, cambia aquí.
const stored = {
  domain: 'mi-tienda',
  tenantId: 't1',
  name: 'Mi Tienda',
  logoUrl: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
};

const find = async (item: object | undefined) => {
  const send = jest.fn().mockResolvedValue({ Item: item });
  const tenant = await new DynamoStoreTenantsReader({ send }, () => 'tbl').findByDomain(
    'mi-tienda',
  );
  expect(send.mock.calls[0][0].input).toEqual({ TableName: 'tbl', Key: { domain: 'mi-tienda' } });
  return tenant;
};

it('entrega solo id, nombre y logo', async () => {
  expect(await find(stored)).toEqual({ tenantId: 't1', name: 'Mi Tienda', logoUrl: null });
  expect((await find({ ...stored, logoUrl: 'https://cdn/x.png' }))?.logoUrl).toBe(
    'https://cdn/x.png',
  );
});

it('inexistente o borrada → null', async () => {
  expect(await find(undefined)).toBeNull();
  expect(await find({ ...stored, deletedAt: '2026-02-01T00:00:00.000Z' })).toBeNull();
});
