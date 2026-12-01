import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import { InternalRoute } from "../../../common/decorators/internal-route.decorator";
import { ConcludeEnvelopeReport } from "../../signature/interfaces/conclude-envelope.interface";
import { SignatureReconciliationReport } from "../../signature/interfaces/signature-maintenance.interface";
import { ConcludeEnvelopeService } from "../../signature/services/conclude-envelope.service";
import { SignatureMaintenanceService } from "../../signature/services/signature-maintenance.service";
import { CleanupReport } from "../interfaces/cleanup-report.interface";
import { CleanupService } from "../services/cleanup.service";
import { parseConcludeEnvelope } from "../utils/parse-conclude-envelope.util";

/** Called by .github/workflows/routines.yml (CRON_SECRET). */
@InternalRoute()
@Controller("internal/maintenance")
export class InternalMaintenanceController {
  constructor(
    private readonly signatures: SignatureMaintenanceService,
    private readonly cleanup: CleanupService,
    private readonly conclusions: ConcludeEnvelopeService,
  ) {}

  @Post("signatures")
  @HttpCode(200)
  reconcileSignatures(): Promise<SignatureReconciliationReport> {
    return this.signatures.reconcile();
  }

  /** By hand only, never by a routine. */
  @Post("signatures/conclude")
  @HttpCode(200)
  concludeEnvelope(@Body() body: unknown): Promise<ConcludeEnvelopeReport> {
    const { envelopeId, apply } = parseConcludeEnvelope(body);
    return this.conclusions.execute(envelopeId, apply);
  }

  @Post("cleanup")
  @HttpCode(200)
  runCleanup(): Promise<CleanupReport> {
    return this.cleanup.execute();
  }
}
