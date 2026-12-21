import { tenantsRepo } from '../../../src/data/tenants.repository';
import { handler } from '../../../src/functions/get-onboarding';
import {
  httpEvent,
  NO_TENANT,
  NO_USER_ID,
  parse,
  silenceConsole,
  tenant,
  TENANT_ID,
  USER_ID,
} from '../../support/mocks';

jest.mock('../../../src/data/tenants.repository', () =>
  require('../../support/mocks').repositoryModule(),
);

const repo = jest.mocked(tenantsRepo);
const notCompleted = { createTenant: { completed: false, tenant: null } };

beforeEach(() => {
  jest.resetAllMocks();
  silenceConsole();
});

it('con tienda: completed y sus datos (aunque el token aún no traiga tenantId)', async () => {
  repo.findTenantIdByUser.mockResolvedValue(TENANT_ID);
  repo.findById.mockResolvedValue(tenant());

  expect(parse(await handler(httpEvent({ authorizer: NO_TENANT })))).toEqual({
    status: 200,
    body: {
      code: 200,
      message: 'Onboarding status retrieved successfully',
      data: {
        createTenant: {
          completed: true,
          tenant: {
            id: TENANT_ID,
            name: 'Mi Tienda',
            domain: 'mi-tienda',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        },
      },
    },
  });
  expect(repo.findTenantIdByUser).toHaveBeenCalledWith(USER_ID);
});

it('sin tienda, con tienda borrada o sin id en el token → no completado', async () => {
  repo.findTenantIdByUser.mockResolvedValue(null);
  expect(parse(await handler(httpEvent())).body.data).toEqual(notCompleted);

  repo.findTenantIdByUser.mockResolvedValue(TENANT_ID);
  repo.findById.mockResolvedValue(tenant({ deletedAt: 'x' }));
  expect(parse(await handler(httpEvent())).body.data).toEqual(notCompleted);

  repo.findTenantIdByUser.mockClear();
  expect(parse(await handler(httpEvent({ authorizer: NO_USER_ID }))).body.data).toEqual(
    notCompleted,
  );
  expect(repo.findTenantIdByUser).not.toHaveBeenCalled();
});
