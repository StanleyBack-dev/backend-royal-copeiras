import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { IdempotencyModule } from "../idempotency/idempotency.module";
import { MailModule } from "../mails/mail.module";
import { SignatureModule } from "../signature/signature.module";
import { UserEntity } from "../users/entities/user.entity";
import { InternalMaintenanceController } from "./controllers/internal-maintenance.controller";
import { InternalOperationsController } from "./controllers/internal-operations.controller";
import { AlertAdministratorsService } from "./services/alert-administrators.service";
import { CleanupService } from "./services/cleanup.service";
import { HealthService } from "./services/health.service";

/** Routines, deploy checks and alerts (internal routes only, no GraphQL). */
@Module({
  imports: [
    SignatureModule,
    IdempotencyModule,
    MailModule,
    TypeOrmModule.forFeature([UserEntity]),
  ],
  controllers: [InternalMaintenanceController, InternalOperationsController],
  providers: [CleanupService, HealthService, AlertAdministratorsService],
})
export class MaintenanceModule {}
