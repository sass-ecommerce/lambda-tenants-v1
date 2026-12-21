import {
  DynamoDBClient,
  TransactionCanceledException,
  ConditionalCheckFailedException,
} from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  TransactWriteCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import type { Membership, Tenant } from '../models/tenant';
import { config } from '../shared/config';
import {
  domainPk,
  DOMAIN_SK,
  fromTenantItem,
  memberSk,
  PROFILE_SK,
  tenantPk,
  toDomainItem,
  toMemberItem,
  toTenantItem,
  toUserTenantItem,
  userPk,
  USER_TENANT_SK,
} from './tenants.table';

/** Por qué no se pudo crear la tienda. */
export type CreateTenantFailure = 'DOMAIN_TAKEN' | 'USER_HAS_TENANT' | 'OWNER_NOT_FOUND';

export class CreateTenantConflictError extends Error {
  constructor(public readonly reason: CreateTenantFailure) {
    super(`Tenant not created: ${reason}`);
    this.name = 'CreateTenantConflictError';
  }
}

/** La tienda cambió (o se borró) entre la lectura y la escritura. */
export class TenantConflictError extends Error {
  constructor(tenantId: string) {
    super(`Tenant ${tenantId} changed concurrently`);
    this.name = 'TenantConflictError';
  }
}

export interface TenantsRepository {
  findById(tenantId: string): Promise<Tenant | null>;
  findTenantIdByUser(userId: string): Promise<string | null>;
  /** Tienda + reserva del dominio + miembro + tienda del usuario, en una transacción. */
  create(tenant: Tenant, owner: Membership): Promise<void>;
  /** Compensa create(): marca la tienda como borrada y libera dominio y usuario. */
  undoCreate(tenant: Tenant, owner: Membership, deletedAt: string): Promise<void>;
  updateLogo(
    current: Tenant,
    logo: { logoKey: string | null; logoUrl: string | null } | null,
    updatedAt: string,
  ): Promise<Tenant>;
}

interface DocumentClient {
  send(command: unknown): Promise<unknown>;
}

const ACTIVE_ITEM = 'attribute_exists(pk) AND attribute_not_exists(deletedAt)';

// Orden de los ítems en la transacción de create(): los motivos de
// cancelación vienen en el mismo orden.
const CREATE_FAILURES: (CreateTenantFailure | null)[] = [
  null, // TENANT PROFILE: un UUID repetido no es un caso esperado
  'DOMAIN_TAKEN',
  null, // MEMBER
  'USER_HAS_TENANT',
  'OWNER_NOT_FOUND',
];

export class DynamoTenantsRepository implements TenantsRepository {
  constructor(
    private readonly client: DocumentClient,
    private readonly table: string,
    /** Solo create() la usa; se resuelve al usarla porque las demás funciones no reciben esa variable. */
    private readonly usersTable: () => string,
  ) {}

  async findById(tenantId: string): Promise<Tenant | null> {
    const result = (await this.client.send(
      new GetCommand({
        TableName: this.table,
        Key: { pk: tenantPk(tenantId), sk: PROFILE_SK },
        ConsistentRead: true,
      }),
    )) as { Item?: Record<string, unknown> };
    return fromTenantItem(result.Item);
  }

  async findTenantIdByUser(userId: string): Promise<string | null> {
    const result = (await this.client.send(
      new GetCommand({
        TableName: this.table,
        Key: { pk: userPk(userId), sk: USER_TENANT_SK },
        ConsistentRead: true,
      }),
    )) as { Item?: Record<string, unknown> };
    return (result.Item?.tenantId as string | undefined) ?? null;
  }

  async create(tenant: Tenant, owner: Membership): Promise<void> {
    const notExists = 'attribute_not_exists(pk)';
    try {
      await this.client.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Put: {
                TableName: this.table,
                Item: toTenantItem(tenant),
                ConditionExpression: notExists,
              },
            },
            {
              Put: {
                TableName: this.table,
                Item: toDomainItem(tenant),
                ConditionExpression: notExists,
              },
            },
            {
              Put: {
                TableName: this.table,
                Item: toMemberItem(owner),
                ConditionExpression: notExists,
              },
            },
            {
              Put: {
                TableName: this.table,
                Item: toUserTenantItem(owner),
                ConditionExpression: notExists,
              },
            },
            {
              // El dueño existe y no está borrado (formato de lambda-users-v1).
              ConditionCheck: {
                TableName: this.usersTable(),
                Key: { pk: userPk(owner.userId), sk: 'PROFILE' },
                ConditionExpression: ACTIVE_ITEM,
              },
            },
          ],
        }),
      );
    } catch (error) {
      if (error instanceof TransactionCanceledException) {
        const failed = (error.CancellationReasons ?? []).findIndex(
          (reason) => reason.Code === 'ConditionalCheckFailed',
        );
        const reason = CREATE_FAILURES[failed];
        if (reason) throw new CreateTenantConflictError(reason);
      }
      throw error;
    }
  }

  async undoCreate(tenant: Tenant, owner: Membership, deletedAt: string): Promise<void> {
    const sameTenant = 'tenantId = :tenantId';
    const values = { ':tenantId': tenant.tenantId };
    await this.client.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            // Se marca en vez de eliminarla: el stream publica tenant.deleted con
            // un updatedAt posterior al de tenant.created, y la lectura queda
            // bien aunque los eventos lleguen desordenados.
            Update: {
              TableName: this.table,
              Key: { pk: tenantPk(tenant.tenantId), sk: PROFILE_SK },
              UpdateExpression: 'SET deletedAt = :deletedAt, updatedAt = :deletedAt',
              ConditionExpression: ACTIVE_ITEM,
              ExpressionAttributeValues: { ':deletedAt': deletedAt },
            },
          },
          {
            Delete: {
              TableName: this.table,
              Key: { pk: domainPk(tenant.domain), sk: DOMAIN_SK },
              ConditionExpression: sameTenant,
              ExpressionAttributeValues: values,
            },
          },
          {
            Delete: {
              TableName: this.table,
              Key: { pk: tenantPk(tenant.tenantId), sk: memberSk(owner.userId) },
            },
          },
          {
            Delete: {
              TableName: this.table,
              Key: { pk: userPk(owner.userId), sk: USER_TENANT_SK },
              ConditionExpression: sameTenant,
              ExpressionAttributeValues: values,
            },
          },
        ],
      }),
    );
  }

  async updateLogo(
    current: Tenant,
    logo: { logoKey: string | null; logoUrl: string | null } | null,
    updatedAt: string,
  ): Promise<Tenant> {
    const set = ['updatedAt = :updatedAt'];
    const values: Record<string, unknown> = { ':updatedAt': updatedAt };
    if (logo) {
      set.push('logoKey = :logoKey', 'logoUrl = :logoUrl');
      values[':logoKey'] = logo.logoKey;
      values[':logoUrl'] = logo.logoUrl;
    }
    try {
      await this.client.send(
        new UpdateCommand({
          TableName: this.table,
          Key: { pk: tenantPk(current.tenantId), sk: PROFILE_SK },
          UpdateExpression: `SET ${set.join(', ')}`,
          ConditionExpression: ACTIVE_ITEM,
          ExpressionAttributeValues: values,
        }),
      );
    } catch (error) {
      if (error instanceof ConditionalCheckFailedException) {
        throw new TenantConflictError(current.tenantId);
      }
      throw error;
    }
    return { ...current, ...(logo ?? {}), updatedAt };
  }
}

let instance: TenantsRepository | undefined;
const getInstance = (): TenantsRepository =>
  (instance ??= new DynamoTenantsRepository(
    DynamoDBDocumentClient.from(new DynamoDBClient({ region: config.region }), {
      marshallOptions: { removeUndefinedValues: true },
    }),
    config.tenantsTable,
    () => config.usersTable,
  ));

/** Repositorio de la tabla; el cliente se crea al primer uso. */
export const tenantsRepo: TenantsRepository = {
  findById: (...args) => getInstance().findById(...args),
  findTenantIdByUser: (...args) => getInstance().findTenantIdByUser(...args),
  create: (...args) => getInstance().create(...args),
  undoCreate: (...args) => getInstance().undoCreate(...args),
  updateLogo: (...args) => getInstance().updateLogo(...args),
};
