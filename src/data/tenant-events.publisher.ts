import { EventBridgeClient, PutEventsCommand } from '@aws-sdk/client-eventbridge';
import type { TenantEvent } from '../models/tenant-event';
import { config } from '../shared/config';

/** Source de los eventos tenant.* en el bus (regla ctv-rule-tenants-<env>). */
export const TENANT_EVENT_SOURCE = 'ctv.tenants';

export interface TenantEventsPublisher {
  /** Publica un evento; lanza si EventBridge lo rechaza. Devuelve el id del evento. */
  publish(event: TenantEvent): Promise<string | undefined>;
}

class EventBridgeTenantEventsPublisher implements TenantEventsPublisher {
  private client?: EventBridgeClient;

  async publish(event: TenantEvent): Promise<string | undefined> {
    this.client ??= new EventBridgeClient({ region: config.region });
    const response = await this.client.send(
      new PutEventsCommand({
        Entries: [
          {
            EventBusName: config.eventBusArn,
            Source: TENANT_EVENT_SOURCE,
            DetailType: event.detailType,
            Detail: JSON.stringify(event.detail),
          },
        ],
      }),
    );

    if (response.FailedEntryCount && response.FailedEntryCount > 0) {
      const entry = response.Entries?.[0];
      throw new Error(
        `EventBridge rejected ${event.detailType}: ${entry?.ErrorCode} ${entry?.ErrorMessage}`,
      );
    }
    return response.Entries?.[0]?.EventId;
  }
}

export const tenantEventsPublisher: TenantEventsPublisher = new EventBridgeTenantEventsPublisher();
