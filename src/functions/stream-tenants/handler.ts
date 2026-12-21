import type { DynamoDBBatchResponse, DynamoDBStreamEvent } from 'aws-lambda';
import { tenantEventsPublisher } from '../../data/tenant-events.publisher';
import { toTenantEvent } from './tenant-event.mapper';

/**
 * Lee el stream de ctv-tbl-tenants-write-<env> (solo ítems PROFILE, por el
 * filtro de Terraform) y publica tenant.* en EventBridge. Los registros se
 * procesan en orden; ante el primer fallo se devuelve ese registro como
 * batchItemFailure, así Lambda reintenta desde ahí sin saltarse el orden.
 * Agotados los reintentos, el lote va a la cola ctv-sqs-tenants-stream-dlq.
 */
export const handler = async (event: DynamoDBStreamEvent): Promise<DynamoDBBatchResponse> => {
  for (const record of event.Records) {
    const sequenceNumber = record.dynamodb?.SequenceNumber ?? '';
    try {
      const tenantEvent = toTenantEvent(record);
      if (!tenantEvent) continue;

      const eventId = await tenantEventsPublisher.publish(tenantEvent);
      console.log(
        JSON.stringify({
          message: 'tenant event published',
          detailType: tenantEvent.detailType,
          tenantId: tenantEvent.detail.tenantId,
          eventId,
          sequenceNumber,
        }),
      );
    } catch (error) {
      console.error(
        JSON.stringify({
          message: 'tenant event publish failed',
          sequenceNumber,
          eventName: record.eventName,
          error: error instanceof Error ? error.message : String(error),
        }),
      );
      return { batchItemFailures: [{ itemIdentifier: sequenceNumber }] };
    }
  }
  return { batchItemFailures: [] };
};
