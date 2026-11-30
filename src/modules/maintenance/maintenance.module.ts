import { Module } from "@nestjs/common";
import { IdempotencyModule } from "../idempotency/idempotency.module";
import { SignatureModule } from "../signature/signature.module";
import { InternalMaintenanceController } from "./controllers/internal-maintenance.controller";
import { CleanupService } from "./services/cleanup.service";

/** Scheduled housekeeping (internal routes only, no GraphQL). */
@Module({
  imports: [SignatureModule, IdempotencyModule],
  controllers: [InternalMaintenanceController],
  providers: [CleanupService],
})
export class MaintenanceModule {}
