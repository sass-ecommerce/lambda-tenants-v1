import { marshall } from '@aws-sdk/util-dynamodb';
import type { DynamoDBRecord, DynamoDBStreamEvent } from 'aws-lambda';
import { tenantEventsPublisher } from '../../../src/data/tenant-events.publisher';
import { toTenantItem } from '../../../src/data/tenants.table';
import { handler } from '../../../src/functions/stream-tenants';
import { toTenantEvent } from '../../../src/functions/stream-tenants/tenant-event.mapper';
import type { Tenant } from '../../../src/models/tenant';
import { silenceConsole, tenant } from '../../support/mocks';

jest.mock('../../../src/data/tenant-events.publisher', () => ({
  tenantEventsPublisher: { publish: jest.fn() },
}));

const publisher = jest.mocked(tenantEventsPublisher);

const image = (t: Tenant) => marshall(toTenantItem(t), { removeUndefinedValues: true }) as never;

const record = (
  eventName: DynamoDBRecord['eventName'],
  before: Tenant | null,
  after: Tenant | null,
  seq = '1',
): DynamoDBRecord => ({
  eventName,
  dynamodb: {
    SequenceNumber: seq,
    ...(before ? { OldImage: image(before) } : {}),
    ...(after ? { NewImage: image(after) } : {}),
  },
});

const detail = (t: Tenant) => ({
  tenantId: t.tenantId,
  domain: t.domain,
  name: t.name,
  logoUrl: t.logoUrl,
  createdAt: t.createdAt,
  updatedAt: t.updatedAt,
});

describe('toTenantEvent', () => {
  const later = tenant({ logoUrl: 'https://cdn/x.png', updatedAt: '2026-01-02T00:00:00.000Z' });
  const deleted = tenant({
    deletedAt: '2026-01-03T00:00:00.000Z',
    updatedAt: '2026-01-03T00:00:00.000Z',
  });

  it('alta → tenant.created con la tienda completa', () => {
    expect(toTenantEvent(record('INSERT', null, tenant()))).toEqual({
      detailType: 'tenant.created',
      detail: detail(tenant()),
    });
  });

  it('cambio → tenant.updated; escritura sin cambios → nada', () => {
    expect(toTenantEvent(record('MODIFY', tenant(), later))).toEqual({
      detailType: 'tenant.updated',
      detail: detail(later),
    });
    expect(toTenantEvent(record('MODIFY', tenant(), tenant()))).toBeNull();
  });

  it('marcar deletedAt → tenant.deleted con el updatedAt del borrado', () => {
    expect(toTenantEvent(record('MODIFY', tenant(), deleted))).toEqual({
      detailType: 'tenant.deleted',
      detail: detail(deleted),
    });
    expect(toTenantEvent(record('MODIFY', deleted, deleted))).toBeNull();
  });

  it('alta de una tienda ya borrada (carga inicial) → nada', () => {
    expect(toTenantEvent(record('INSERT', null, deleted))).toBeNull();
  });

  it('eliminación manual → tenant.deleted con updatedAt actual', () => {
    const event = toTenantEvent(record('REMOVE', tenant(), null));
    expect(event?.detailType).toBe('tenant.deleted');
    expect(event!.detail.updatedAt > tenant().updatedAt).toBe(true);
  });
});

describe('handler', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    silenceConsole();
  });

  it('publica en orden y, ante un fallo, devuelve ese registro para reintentar desde ahí', async () => {
    publisher.publish.mockResolvedValueOnce('e1').mockRejectedValueOnce(new Error('throttled'));
    const event: DynamoDBStreamEvent = {
      Records: [
        record('INSERT', null, tenant(), '1'),
        record('MODIFY', tenant(), tenant({ name: 'Otra', updatedAt: 'z' }), '2'),
        record('INSERT', null, tenant(), '3'),
      ],
    };

    expect(await handler(event)).toEqual({ batchItemFailures: [{ itemIdentifier: '2' }] });
    expect(publisher.publish).toHaveBeenCalledTimes(2);
  });
});
