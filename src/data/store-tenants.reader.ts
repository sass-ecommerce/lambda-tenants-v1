import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import type { StoreTenant } from '../models/store-tenant';
import { config } from '../shared/config';

/**
 * Lectura de ctv-tbl-tenants-read-<env> para la tienda pública. La llena
 * event-rule-tenants (lambda-event-rule-v1); aquí nunca se escribe. Clave: domain.
 */
export interface StoreTenantsReader {
  /** null si el dominio no existe o la tienda fue borrada (deletedAt). */
  findByDomain(domain: string): Promise<StoreTenant | null>;
}

interface DocumentClient {
  send(command: unknown): Promise<unknown>;
}

export class DynamoStoreTenantsReader implements StoreTenantsReader {
  constructor(
    private readonly client: DocumentClient,
    private readonly table: () => string,
  ) {}

  async findByDomain(domain: string): Promise<StoreTenant | null> {
    const { Item: item } = (await this.client.send(
      new GetCommand({ TableName: this.table(), Key: { domain } }),
    )) as { Item?: Record<string, unknown> };
    if (!item || item.deletedAt) return null;
    return {
      tenantId: item.tenantId as string,
      name: item.name as string,
      logoUrl: (item.logoUrl as string | null | undefined) ?? null,
    };
  }
}

let instance: StoreTenantsReader | undefined;
const getInstance = (): StoreTenantsReader =>
  (instance ??= new DynamoStoreTenantsReader(
    DynamoDBDocumentClient.from(new DynamoDBClient({ region: config.region })),
    () => config.tenantsReadTable,
  ));

/** Lector de la tabla; el cliente se crea al primer uso. */
export const storeTenantsReader: StoreTenantsReader = {
  findByDomain: (...args) => getInstance().findByDomain(...args),
};
