/**
 * Carga inicial: copia tenants y tenant_users de Postgres a
 * ctv-tbl-tenants-write-<stage>, con los mismos UUID (custom:tenantId en
 * Cognito ya apunta a ellos).
 *
 *   npm run backfill -- --stage dev            # simulación: solo muestra qué haría
 *   npm run backfill -- --stage dev --apply    # escribe y verifica
 *
 * - Lee la URL de Postgres del SecureString /<stage>/ctv/database/postgres-url
 *   (o de POSTGRES_URL si está definida). Nunca la imprime.
 * - Tiendas borradas: solo su PROFILE (con deletedAt), sin reserva de dominio.
 * - Miembros: los activos de tiendas activas. Un usuario con más de una tienda
 *   activa detiene la carga (el modelo nuevo admite una por usuario).
 * - No pisa ítems que ya existan: se informan y se saltan.
 * - Cada tienda activa nueva pasa por el stream y llena la tabla de lectura.
 */
import { ConditionalCheckFailedException, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { Client } from 'pg';
import {
  toDomainItem,
  toMemberItem,
  toTenantItem,
  toUserTenantItem,
} from '../src/data/tenants.table';
import type { Membership, Tenant } from '../src/models/tenant';

const REGION = process.env.AWS_REGION ?? 'us-east-1';

interface TenantRow {
  id: string;
  name: string;
  domain: string;
  logo_key: string | null;
  logo_url: string | null;
  created_at: Date;
  updated_at: Date | null;
  deleted_at: Date | null;
}

interface MemberRow {
  tenant_id: string;
  user_id: string;
  role: string;
  created_at: Date;
}

const parseArgs = () => {
  const args = process.argv.slice(2);
  const stageIndex = args.indexOf('--stage');
  const stage = stageIndex >= 0 ? args[stageIndex + 1] : 'dev';
  if (!['dev', 'staging', 'prod'].includes(stage)) throw new Error(`Invalid --stage ${stage}`);
  return { stage, apply: args.includes('--apply') };
};

const getPostgresUrl = async (stage: string): Promise<string> => {
  if (process.env.POSTGRES_URL) return process.env.POSTGRES_URL;
  const { Parameter } = await new SSMClient({ region: REGION }).send(
    new GetParameterCommand({ Name: `/${stage}/ctv/database/postgres-url`, WithDecryption: true }),
  );
  if (!Parameter?.Value) throw new Error('Postgres URL parameter is empty');
  const url = new URL(Parameter.Value);
  url.searchParams.delete('sslmode');
  return url.toString();
};

const toTenant = (row: TenantRow): Tenant => ({
  tenantId: row.id,
  name: row.name,
  domain: row.domain,
  logoKey: row.logo_key,
  logoUrl: row.logo_url,
  createdAt: row.created_at.toISOString(),
  updatedAt: (row.updated_at ?? row.created_at).toISOString(),
  ...(row.deleted_at ? { deletedAt: row.deleted_at.toISOString() } : {}),
});

const toMembership = (row: MemberRow): Membership => ({
  tenantId: row.tenant_id,
  userId: row.user_id,
  role: row.role,
  createdAt: row.created_at.toISOString(),
});

const sameItem = (expected: object, actual: Record<string, unknown> | undefined): boolean =>
  actual !== undefined &&
  Object.entries(expected).every(([key, value]) => actual[key] === value) &&
  Object.keys(actual).length === Object.keys(expected).length;

const main = async () => {
  const { stage, apply } = parseArgs();
  const table = `ctv-tbl-tenants-write-${stage}`;
  console.log(`${apply ? 'APLICANDO' : 'SIMULACIÓN'} — Postgres → ${table}`);

  const pg = new Client({
    connectionString: await getPostgresUrl(stage),
    ssl: { rejectUnauthorized: false },
  });
  await pg.connect();
  const tenantRows = (
    await pg.query<TenantRow>(
      'SELECT id, name, domain, logo_key, logo_url, created_at, updated_at, deleted_at FROM tenants ORDER BY created_at',
    )
  ).rows;
  const memberRows = (
    await pg.query<MemberRow>(
      `SELECT tu.tenant_id, tu.user_id, r.name AS role, tu.created_at
         FROM tenant_users tu
         JOIN roles r ON r.id = tu.role_id
         JOIN tenants t ON t.id = tu.tenant_id
        WHERE tu.deleted_at IS NULL AND t.deleted_at IS NULL
        ORDER BY tu.created_at`,
    )
  ).rows;
  await pg.end();

  const tenants = tenantRows.map(toTenant);
  const active = tenants.filter((tenant) => !tenant.deletedAt);
  const members = memberRows.map(toMembership);

  const domains = new Set<string>();
  for (const tenant of active) {
    if (domains.has(tenant.domain)) throw new Error(`Dominio activo repetido: ${tenant.domain}`);
    if (!/^[a-z0-9-]+$/.test(tenant.domain)) throw new Error(`Dominio inválido: ${tenant.domain}`);
    domains.add(tenant.domain);
  }
  const users = new Set<string>();
  for (const member of members) {
    if (users.has(member.userId)) {
      throw new Error(
        `El usuario ${member.userId} tiene más de una tienda activa. Resolver en Postgres.`,
      );
    }
    users.add(member.userId);
  }

  const items = [
    ...tenants.map(toTenantItem),
    ...active.map(toDomainItem),
    ...members.map(toMemberItem),
    ...members.map(toUserTenantItem),
  ];
  console.log(
    `Postgres: ${tenants.length} tiendas (${active.length} activas), ${members.length} miembros activos → ${items.length} ítems`,
  );
  if (!apply) {
    console.log('Nada escrito. Repetir con --apply para cargar.');
    return;
  }

  const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({ region: REGION }));
  let written = 0;
  let skipped = 0;
  for (const item of items) {
    try {
      await dynamo.send(
        new PutCommand({
          TableName: table,
          Item: item,
          ConditionExpression: 'attribute_not_exists(pk)',
        }),
      );
      written++;
    } catch (error) {
      if (!(error instanceof ConditionalCheckFailedException)) throw error;
      skipped++;
      console.warn(`Ya existía, no se toca: ${item.pk} ${item.sk}`);
    }
  }

  let mismatches = 0;
  for (const expected of items) {
    const { Item } = await dynamo.send(
      new GetCommand({
        TableName: table,
        Key: { pk: expected.pk, sk: expected.sk },
        ConsistentRead: true,
      }),
    );
    if (!sameItem(expected, Item)) {
      mismatches++;
      console.error(`Distinto o faltante: ${expected.pk} ${expected.sk}`);
    }
  }
  console.log(`Escritos: ${written}. Saltados (ya existían): ${skipped}.`);
  console.log(
    mismatches === 0
      ? `OK: ${items.length} ítems verificados.`
      : `ATENCIÓN: ${mismatches} ítems difieren de Postgres (revisar si son los que ya existían).`,
  );
  if (mismatches > 0) process.exitCode = 1;
};

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
