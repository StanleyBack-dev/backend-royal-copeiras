import { Injectable } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource, EntityManager } from "typeorm";
import { AppException } from "../../../common/exceptions/app-exception";
import { APP_ERRORS } from "../../../common/exceptions/app-errors.catalog";
import { SignatureRequestEntity } from "../entities/signature-request.entity";
import { WebhookEventStatus } from "../enums/webhook-event-status.enum";
import { SignatureWebhookEvent } from "../interfaces/signature-webhook.interface";
import { parseSignatureWebhook } from "../utils/parse-signature-webhook.util";
import { ApplySignatureEventService } from "./apply-signature-event.service";
import { SignatureWebhookInboxService } from "./signature-webhook-inbox.service";

type Outcome = WebhookEventStatus.PROCESSED | WebhookEventStatus.IGNORED;

/**
 * Applies a stored event in one transaction: its effects and the event itself,
 * all or nothing.
 */
@Injectable()
export class ProcessSignatureWebhookService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly inbox: SignatureWebhookInboxService,
    private readonly applier: ApplySignatureEventService,
  ) {}

  async execute(id: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const stored = await this.inbox.lock(manager, id);
      const isDone =
        stored.status === WebhookEventStatus.PROCESSED ||
        stored.status === WebhookEventStatus.IGNORED;
      if (isDone) {
        return;
      }

      const outcome = await this.apply(
        manager,
        parseSignatureWebhook(stored.payload),
      );
      await this.inbox.finish(manager, id, outcome);
    });
  }

  private async apply(
    manager: EntityManager,
    event: SignatureWebhookEvent,
  ): Promise<Outcome> {
    if (!event.envelopeId) {
      return WebhookEventStatus.IGNORED;
    }
    if (await this.applier.execute(manager, event)) {
      return WebhookEventStatus.PROCESSED;
    }

    await this.assertNotBeingSent(manager, event);
    return WebhookEventStatus.IGNORED;
  }

  /**
   * The event may arrive before the request that created its document has
   * finished saving. Failing makes the provider deliver it again later.
   */
  private async assertNotBeingSent(
    manager: EntityManager,
    event: SignatureWebhookEvent,
  ): Promise<void> {
    const matters =
      event.signerOutcome ||
      event.documentOutcome ||
      event.completedSigners.length > 0;
    if (!matters) {
      return;
    }

    const isBeingSent = await manager.existsBy(SignatureRequestEntity, {
      envelopeId: event.envelopeId,
      isActive: true,
    });
    if (isBeingSent) {
      throw AppException.from(APP_ERRORS.signatures.webhookNotReady, undefined);
    }
  }
}
