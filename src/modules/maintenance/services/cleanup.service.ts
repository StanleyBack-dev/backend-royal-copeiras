import { Injectable, Logger } from "@nestjs/common";
import { IdempotencyKeyStoreService } from "../../idempotency/services/idempotency-key-store.service";
import { SignatureMaintenanceService } from "../../signature/services/signature-maintenance.service";
import { CleanupReport } from "../interfaces/cleanup-report.interface";

/** Drops data past its retention. Each module purges its own. */
@Injectable()
export class CleanupService {
  private readonly logger = new Logger(CleanupService.name);

  constructor(
    private readonly idempotencyKeys: IdempotencyKeyStoreService,
    private readonly signatures: SignatureMaintenanceService,
  ) {}

  async execute(): Promise<CleanupReport> {
    const report = {
      idempotencyKeys: await this.idempotencyKeys.purgeExpired(),
      webhookEvents: await this.signatures.purge(),
    };
    this.logger.log(`Daily cleanup: ${JSON.stringify(report)}`);
    return report;
  }
}
