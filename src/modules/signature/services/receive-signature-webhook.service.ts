import { Injectable, Logger } from "@nestjs/common";
import { WebhookEventStatus } from "../enums/webhook-event-status.enum";
import { buildDeliveryKey } from "../utils/build-delivery-key.util";
import { parseSignatureWebhook } from "../utils/parse-signature-webhook.util";
import { ProcessSignatureWebhookService } from "./process-signature-webhook.service";
import { SignatureWebhookInboxService } from "./signature-webhook-inbox.service";

const DONE_STATUSES = [
  WebhookEventStatus.PROCESSED,
  WebhookEventStatus.IGNORED,
];

/**
 * Anything thrown from here becomes a 5xx, which is what makes the provider
 * deliver again. A repeated delivery of a finished event is just acknowledged.
 */
@Injectable()
export class ReceiveSignatureWebhookService {
  private readonly logger = new Logger(ReceiveSignatureWebhookService.name);

  constructor(
    private readonly inbox: SignatureWebhookInboxService,
    private readonly processor: ProcessSignatureWebhookService,
  ) {}

  async execute(payload: unknown, webhookId?: unknown): Promise<void> {
    const event = parseSignatureWebhook(payload);
    const stored = await this.inbox.store({
      deliveryKey: buildDeliveryKey(webhookId, event.eventId, payload),
      eventName: event.name,
      envelopeId: event.envelopeId,
      payload,
    });

    if (DONE_STATUSES.includes(stored.status)) {
      return;
    }

    try {
      await this.processor.execute(stored.id);
    } catch (error) {
      await this.recordFailure(stored.id, error);
      throw error;
    }
  }

  private async recordFailure(id: string, error: unknown): Promise<void> {
    this.logger.error(
      `Webhook event ${id} failed`,
      (error as Error | undefined)?.stack,
    );

    try {
      await this.inbox.fail(id, error);
    } catch (failure) {
      this.logger.error(
        `Could not record the failure of webhook event ${id}`,
        (failure as Error | undefined)?.stack,
      );
    }
  }
}
