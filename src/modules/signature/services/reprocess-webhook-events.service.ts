import { Injectable, Logger } from "@nestjs/common";
import { JobReport } from "../interfaces/signature-maintenance.interface";
import { runJob } from "../utils/run-job.util";
import { ProcessSignatureWebhookService } from "./process-signature-webhook.service";
import { SignatureWebhookInboxService } from "./signature-webhook-inbox.service";

/** Events the provider will not deliver anymore, or whose processing crashed. */
@Injectable()
export class ReprocessWebhookEventsService {
  private readonly logger = new Logger(ReprocessWebhookEventsService.name);

  constructor(
    private readonly inbox: SignatureWebhookInboxService,
    private readonly processor: ProcessSignatureWebhookService,
  ) {}

  async processDue(): Promise<JobReport> {
    return runJob(
      () => this.inbox.claimNext(),
      async ({ id, isLastAttempt }) => {
        try {
          await this.processor.execute(id);
          return "done";
        } catch (error) {
          this.logger.error(
            `Webhook event ${id} failed again${isLastAttempt ? ", giving up" : ""}`,
            (error as Error | undefined)?.stack,
          );
          await this.inbox.fail(id, error);
          return isLastAttempt ? "gaveUp" : "failed";
        }
      },
    );
  }
}
