import { Controller, HttpCode, Post } from "@nestjs/common";
import { InternalRoute } from "../../../common/decorators/internal-route.decorator";
import { SignatureReconciliationReport } from "../../signature/interfaces/signature-maintenance.interface";
import { SignatureMaintenanceService } from "../../signature/services/signature-maintenance.service";
import { CleanupReport } from "../interfaces/cleanup-report.interface";
import { CleanupService } from "../services/cleanup.service";

/** Called by .github/workflows/routines.yml (CRON_SECRET). */
@InternalRoute()
@Controller("internal/maintenance")
export class InternalMaintenanceController {
  constructor(
    private readonly signatures: SignatureMaintenanceService,
    private readonly cleanup: CleanupService,
  ) {}

  @Post("signatures")
  @HttpCode(200)
  reconcileSignatures(): Promise<SignatureReconciliationReport> {
    return this.signatures.reconcile();
  }

  @Post("cleanup")
  @HttpCode(200)
  runCleanup(): Promise<CleanupReport> {
    return this.cleanup.execute();
  }
}
