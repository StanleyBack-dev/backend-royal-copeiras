import { Injectable } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource, EntityManager } from "typeorm";
import {
  FINISHED_EVENT_RETENTION_DAYS,
  MAX_WEBHOOK_EVENT_ATTEMPTS,
  UNFINISHED_EVENT_RETENTION_DAYS,
} from "../constants/signature-maintenance.constant";
import { retryDelaySql } from "../utils/retry-delay.util";
import { WebhookEventStatus } from "../enums/webhook-event-status.enum";
import {
  StoredWebhookEvent,
  WebhookDelivery,
} from "../interfaces/signature-webhook.interface";

const MAX_ERROR_LENGTH = 1000;
const MAX_EVENT_NAME_LENGTH = 80;
const MAX_ENVELOPE_ID_LENGTH = 120;

/** Every delivery is kept before it is processed, so none is lost to a bug. */
@Injectable()
export class SignatureWebhookInboxService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async store(
    delivery: WebhookDelivery,
  ): Promise<Pick<StoredWebhookEvent, "id" | "status">> {
    const rows: Array<Pick<StoredWebhookEvent, "id" | "status">> =
      await this.dataSource.query(
        `
          INSERT INTO tb_signature_webhook_events AS e (
            delivery_key, event_name, envelope_id, payload, status
          ) VALUES ($1, $2, $3, $4, '${WebhookEventStatus.RECEIVED}')
          ON CONFLICT (delivery_key) DO UPDATE SET
            attempts = e.attempts + 1,
            updated_at = now()
          RETURNING e.idtb_signature_webhook_events AS id, e.status
        `,
        [
          delivery.deliveryKey,
          delivery.eventName.slice(0, MAX_EVENT_NAME_LENGTH),
          delivery.envelopeId?.slice(0, MAX_ENVELOPE_ID_LENGTH) ?? null,
          JSON.stringify(delivery.payload ?? null),
        ],
      );

    return rows[0];
  }

  /** Simultaneous deliveries of the same event wait here for each other. */
  async lock(manager: EntityManager, id: string): Promise<StoredWebhookEvent> {
    const rows: StoredWebhookEvent[] = await manager.query(
      `
        SELECT idtb_signature_webhook_events AS id, status, payload
        FROM tb_signature_webhook_events
        WHERE idtb_signature_webhook_events = $1
        FOR UPDATE
      `,
      [id],
    );

    return rows[0];
  }

  /** Part of the transaction that applies the event: both or none. */
  async finish(
    manager: EntityManager,
    id: string,
    status: WebhookEventStatus.PROCESSED | WebhookEventStatus.IGNORED,
  ): Promise<void> {
    await manager.query(
      `
        UPDATE tb_signature_webhook_events
        SET status = $2, last_error = NULL, processed_at = now(),
            updated_at = now()
        WHERE idtb_signature_webhook_events = $1
      `,
      [id, status],
    );
  }

  /**
   * Takes the next event left unfinished. The delay also keeps away from a
   * delivery being processed at this very moment.
   */
  async claimNext(): Promise<{ id: string; isLastAttempt: boolean } | null> {
    const [rows]: [Array<{ id: string; isLastAttempt: boolean }>, number] =
      await this.dataSource.query(
        `
          UPDATE tb_signature_webhook_events AS e
          SET attempts = e.attempts + 1, updated_at = now()
          WHERE e.idtb_signature_webhook_events = (
            SELECT idtb_signature_webhook_events
            FROM tb_signature_webhook_events
            WHERE status IN ('${WebhookEventStatus.RECEIVED}', '${WebhookEventStatus.FAILED}')
              AND attempts < ${MAX_WEBHOOK_EVENT_ATTEMPTS}
              AND updated_at < now() - ${retryDelaySql("attempts")}
            ORDER BY updated_at
            LIMIT 1
            FOR UPDATE SKIP LOCKED
          )
          RETURNING e.idtb_signature_webhook_events AS id,
            e.attempts >= ${MAX_WEBHOOK_EVENT_ATTEMPTS} AS "isLastAttempt"
        `,
      );

    return rows[0] ?? null;
  }

  /** Payloads hold personal data, kept only while useful to investigate. */
  async purge(): Promise<number> {
    const [, removed]: [unknown[], number] = await this.dataSource.query(
      `
        DELETE FROM tb_signature_webhook_events
        WHERE created_at < now() - make_interval(days => CASE
          WHEN status IN ('${WebhookEventStatus.PROCESSED}', '${WebhookEventStatus.IGNORED}')
          THEN ${FINISHED_EVENT_RETENTION_DAYS}
          ELSE ${UNFINISHED_EVENT_RETENTION_DAYS} END)
      `,
    );

    return removed;
  }

  async fail(id: string, error: unknown): Promise<void> {
    const message = error instanceof Error ? error.message : String(error);
    await this.dataSource.query(
      `
        UPDATE tb_signature_webhook_events
        SET status = '${WebhookEventStatus.FAILED}', last_error = $2,
            updated_at = now()
        WHERE idtb_signature_webhook_events = $1
          AND status NOT IN ('${WebhookEventStatus.PROCESSED}', '${WebhookEventStatus.IGNORED}')
      `,
      [id, message.slice(0, MAX_ERROR_LENGTH)],
    );
  }
}
