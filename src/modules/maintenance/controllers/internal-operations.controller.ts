import { Body, Controller, Get, HttpCode, Post } from "@nestjs/common";
import { InternalRoute } from "../../../common/decorators/internal-route.decorator";
import { HealthReport } from "../interfaces/health-report.interface";
import { AlertAdministratorsService } from "../services/alert-administrators.service";
import { HealthService } from "../services/health.service";
import { parseWorkflowFailure } from "../utils/parse-workflow-failure.util";

/** Called by the GitHub Actions workflows (CRON_SECRET). */
@InternalRoute()
@Controller("internal")
export class InternalOperationsController {
  constructor(
    private readonly healthService: HealthService,
    private readonly alerts: AlertAdministratorsService,
  ) {}

  @Get("health")
  health(): Promise<HealthReport> {
    return this.healthService.check();
  }

  @Post("alerts/workflow-failed")
  @HttpCode(200)
  workflowFailed(@Body() body: unknown): Promise<{ notified: number }> {
    return this.alerts.execute(parseWorkflowFailure(body));
  }
}
