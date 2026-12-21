import {
  ConditionalCheckFailedException,
  TransactionCanceledException,
} from '@aws-sdk/client-dynamodb';
import {
  CreateTenantConflictError,
  DynamoTenantsRepository,
  TenantConflictError,
} from '../../src/data/tenants.repository';
import { tenant, TENANT_ID, USER_ID } from '../support/mocks';

// Único test que mira los comandos de DynamoDB: usa un cliente falso.

const TABLE = 'ctv-tbl-tenants-write-test';
const USERS = 'ctv-tbl-users-write-test';
const owner = { tenantId: TENANT_ID, userId: USER_ID, role: 'ADMINISTRADOR', createdAt: 'T' };

const setup = () => {
  const client = { send: jest.fn() };
  return { client, repo: new DynamoTenantsRepository(client, TABLE, () => USERS) };
};

const canceled = (failedIndex: number) =>
  new TransactionCanceledException({
    message: 'canceled',
    $metadata: {},
    CancellationReasons: [0, 1, 2, 3, 4].map((i) => ({
      Code: i === failedIndex ? 'ConditionalCheckFailed' : 'None',
    })),
  });

describe('create', () => {
  it('una transacción: tienda, dominio, miembro, tienda del usuario y dueño activo', async () => {
    const { client, repo } = setup();
    client.send.mockResolvedValue({});

    await repo.create(tenant(), owner);

    const items = client.send.mock.calls[0][0].input.TransactItems;
    expect(
      items.map(
        (i: Record<string, { Item?: { pk: string; sk: string } }>) => i.Put?.Item?.pk ?? 'check',
      ),
    ).toEqual([
      `TENANT#${TENANT_ID}`,
      'DOMAIN#mi-tienda',
      `TENANT#${TENANT_ID}`,
      `USER#${USER_ID}`,
      'check',
    ]);
    expect(items[4].ConditionCheck).toEqual({
      TableName: USERS,
      Key: { pk: `USER#${USER_ID}`, sk: 'PROFILE' },
      ConditionExpression: 'attribute_exists(pk) AND attribute_not_exists(deletedAt)',
    });
  });

  it.each([
    [1, 'DOMAIN_TAKEN'],
    [3, 'USER_HAS_TENANT'],
    [4, 'OWNER_NOT_FOUND'],
  ])('condición %i fallida → %s', async (index, reason) => {
    const { client, repo } = setup();
    client.send.mockRejectedValue(canceled(index));
    await expect(repo.create(tenant(), owner)).rejects.toEqual(
      new CreateTenantConflictError(reason as never),
    );
  });
});

it('undoCreate marca la tienda borrada y libera dominio, miembro y usuario', async () => {
  const { client, repo } = setup();
  client.send.mockResolvedValue({});

  await repo.undoCreate(tenant(), owner, 'D');

  const [update, domain, member, userTenant] = client.send.mock.calls[0][0].input.TransactItems;
  expect(update.Update.UpdateExpression).toBe('SET deletedAt = :deletedAt, updatedAt = :deletedAt');
  expect(domain.Delete.Key).toEqual({ pk: 'DOMAIN#mi-tienda', sk: 'DOMAIN' });
  expect(domain.Delete.ConditionExpression).toBe('tenantId = :tenantId');
  expect(member.Delete.Key).toEqual({ pk: `TENANT#${TENANT_ID}`, sk: `MEMBER#${USER_ID}` });
  expect(userTenant.Delete.Key).toEqual({ pk: `USER#${USER_ID}`, sk: 'TENANT' });
});

it('updateLogo: solo si la tienda sigue activa', async () => {
  const { client, repo } = setup();
  client.send.mockResolvedValue({});

  expect(await repo.updateLogo(tenant(), { logoKey: 'k', logoUrl: 'u' }, 'U')).toEqual(
    tenant({ logoKey: 'k', logoUrl: 'u', updatedAt: 'U' }),
  );
  expect(client.send.mock.calls[0][0].input.UpdateExpression).toBe(
    'SET updatedAt = :updatedAt, logoKey = :logoKey, logoUrl = :logoUrl',
  );

  client.send.mockRejectedValue(
    new ConditionalCheckFailedException({ message: 'x', $metadata: {} }),
  );
  await expect(repo.updateLogo(tenant(), null, 'U')).rejects.toThrow(TenantConflictError);
});
