import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AuthModule } from "../auth/auth.module";
import { SIGNATURE_PROVIDER_TOKEN } from "./contracts/signature.tokens";
import { AssinafyHttpClient } from "./providers/assinafy-http.client";
import { AssinafySignatureProvider } from "./providers/assinafy-signature.provider";
import { SignatureResolver } from "./resolvers/signature.resolver";
import { CancelSignatureRequestService } from "./services/cancel-signature-request.service";
import { CreateSignatureRequestService } from "./services/create-signature-request.service";
import { GetSignatureStatusService } from "./services/get-signature-status.service";
import { SignatureRequestStoreService } from "./services/signature-request-store.service";
import { GetSignaturesService } from "./services/get-signatures.service";
import { SignatureRequestEntity } from "./entities/signature-request.entity";
import { SignatureEntity } from "./entities/signature.entity";
import { ContractsEntity } from "../contracts/entities/contracts.entity";
import { UserEntity } from "../users/entities/user.entity";
import { LeadsEntity } from "../leads/entities/leads.entity";
import { LeadsModule } from "../leads/leads.module";
import { SignatureWebhookEventEntity } from "./entities/signature-webhook-event.entity";
import { AssinafyWebhookGuard } from "./guards/assinafy-webhook.guard";
import { ReceiveSignatureWebhookService } from "./services/receive-signature-webhook.service";
import { SignatureWebhookInboxService } from "./services/signature-webhook-inbox.service";
import { ProcessSignatureWebhookService } from "./services/process-signature-webhook.service";
import { SignatureWebhookController } from "./controllers/signature-webhook.controller";
import { CustomersModule } from "../customers/customers.module";
import { EventsModule } from "../events/events.module";
import { ActivateSignedContractService } from "./services/activate-signed-contract.service";
import { IdempotencyModule } from "../idempotency/idempotency.module";
import { PaymentsModule } from "../payments/payments.module";

@Module({
  imports: [
    AuthModule,
    LeadsModule,
    CustomersModule,
    EventsModule,
    PaymentsModule,
    IdempotencyModule,
    TypeOrmModule.forFeature([
      SignatureEntity,
      SignatureRequestEntity,
      SignatureWebhookEventEntity,
      ContractsEntity,
      UserEntity,
      LeadsEntity,
    ]),
  ],
  controllers: [SignatureWebhookController],
  providers: [
    AssinafyHttpClient,
    SignatureRequestStoreService,
    SignatureResolver,
    CreateSignatureRequestService,
    GetSignatureStatusService,
    CancelSignatureRequestService,
    GetSignaturesService,
    AssinafyWebhookGuard,
    ReceiveSignatureWebhookService,
    SignatureWebhookInboxService,
    ProcessSignatureWebhookService,
    ActivateSignedContractService,
    {
      provide: SIGNATURE_PROVIDER_TOKEN,
      useClass: AssinafySignatureProvider,
    },
  ],
  exports: [
    CreateSignatureRequestService,
    GetSignatureStatusService,
    CancelSignatureRequestService,
    GetSignaturesService,
    ActivateSignedContractService,
  ],
})
export class SignatureModule {}
