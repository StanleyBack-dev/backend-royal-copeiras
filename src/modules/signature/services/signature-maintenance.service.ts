import { Injectable, Logger } from "@nestjs/common";
import {
  JobReport,
  SignatureReconciliationReport,
} from "../interfaces/signature-maintenance.interface";
import { CancelEnvelopesService } from "./cancel-envelopes.service";
import { ReconcileEnvelopesService } from "./reconcile-envelopes.service";
import { ReprocessWebhookEventsService } from "./reprocess-webhook-events.service";
import { ResolveAbandonedRequestsService } from "./resolve-abandoned-requests.service";
import { SignatureWebhookInboxService } from "./signature-webhook-inbox.service";

/** What the scheduled routines do for the signature module. */
@Injectable()
export class SignatureMaintenanceService {
  private readonly logger = new Logger(SignatureMaintenanceService.name);

  constructor(
    private readonly cancellations: CancelEnvelopesService,
    private readonly abandonedRequests: ResolveAbandonedRequestsService,
    private readonly webhookEvents: ReprocessWebhookEventsService,
    private readonly envelopes: ReconcileEnvelopesService,
    private readonly inbox: SignatureWebhookInboxService,
  ) {}

  /** In this order: each step may settle what the next would work on. */
  async reconcile(): Promise<SignatureReconciliationReport> {
    const cancellations = await this.run("cancellations", () =>
      this.cancellations.processDue(),
    );
    const abandonedRequests = await this.run("abandoned requests", () =>
      this.abandonedRequests.processDue(),
    );
    const webhookEvents = await this.run("webhook events", () =>
      this.webhookEvents.processDue(),
    );
    const envelopes = await this.run("envelopes", () =>
      this.envelopes.processDue(),
    );

    const report = {
      cancellations,
      webhookEvents,
      abandonedRequests,
      envelopes,
    };
    this.logger.log(`Signature reconciliation: ${JSON.stringify(report)}`);
    return report;
  }

  purge(): Promise<number> {
    return this.inbox.purge();
  }

  /** A broken step must not keep the others from running. */
  private async run(
    name: string,
    job: () => Promise<JobReport>,
  ): Promise<JobReport> {
    try {
      return await job();
    } catch (error) {
      this.logger.error(
        `Signature maintenance step failed: ${name}`,
        (error as Error | undefined)?.stack,
      );
      return { done: 0, failed: 1, gaveUp: 0 };
    }
  }
}
