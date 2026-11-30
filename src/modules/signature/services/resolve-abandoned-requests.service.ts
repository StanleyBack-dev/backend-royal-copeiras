import { Inject, Injectable, Logger } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource } from "typeorm";
import { ContractsEntity } from "../../contracts/entities/contracts.entity";
import { ContractStatus } from "../../contracts/enums/contract-status.enum";
import {
  SIGNATURE_PROVIDER_NAME,
  SIGNER_TYPES,
} from "../constants/signature-request.constant";
import type {
  ISignatureProvider,
  ProviderAssignment,
} from "../contracts/signature-provider.contract";
import { SIGNATURE_PROVIDER_TOKEN } from "../contracts/signature.tokens";
import { SignatureStatus } from "../enums/signature-status.enum";
import { SignerType } from "../enums/signer-type.enum";
import { JobReport } from "../interfaces/signature-maintenance.interface";
import { ClaimedSignatureRequest } from "../interfaces/signature-request.interface";
import { runJob } from "../utils/run-job.util";
import { CancelEnvelopesService } from "./cancel-envelopes.service";
import { ReconcileEnvelopeService } from "./reconcile-envelope.service";
import { SignatureRequestStoreService } from "./signature-request-store.service";

const AWAITING_STATUSES = [
  ContractStatus.GENERATED,
  ContractStatus.PENDING_SIGNATURE,
];

/**
 * Sends that stopped half way and nobody repeated. If the signers were already
 * invited, what is missing here is saved; otherwise the document that never
 * went out is discarded.
 */
@Injectable()
export class ResolveAbandonedRequestsService {
  private readonly logger = new Logger(ResolveAbandonedRequestsService.name);

  constructor(
    @Inject(SIGNATURE_PROVIDER_TOKEN)
    private readonly signatureProvider: ISignatureProvider,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly store: SignatureRequestStoreService,
    private readonly envelopes: CancelEnvelopesService,
    private readonly reconciler: ReconcileEnvelopeService,
  ) {}

  async processDue(): Promise<JobReport> {
    return runJob(
      () => this.store.claimAbandoned(),
      async (request) => {
        try {
          await this.resolve(request);
          return "done";
        } catch (error) {
          this.logger.error(
            `Abandoned request ${request.id} could not be resolved`,
            (error as Error | undefined)?.stack,
          );
          return "failed";
        } finally {
          // Otherwise a user sending it again would have to wait for the lease.
          await this.store.release(request);
        }
      },
    );
  }

  private async resolve(request: ClaimedSignatureRequest): Promise<void> {
    const contract = await this.dataSource.manager.findOneBy(ContractsEntity, {
      idContracts: request.idContracts,
    });
    const document = await this.signatureProvider.findOpenDocument(
      request.envelopeId!,
    );
    // Gone or ended: the next send starts over by itself.
    if (!document) {
      return;
    }

    const isWanted = contract && AWAITING_STATUSES.includes(contract.status);
    if (!isWanted || !document.assignment) {
      await this.discard(request);
      return;
    }

    await this.adopt(request, document.assignment);
  }

  private async discard(request: ClaimedSignatureRequest): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.findOne(ContractsEntity, {
        where: { idContracts: request.idContracts },
        lock: { mode: "pessimistic_write" },
      });
      // Somebody may have sent it since.
      await this.store.assertOwned(manager, request);
      await this.envelopes.scheduleForEnvelope(manager, request.envelopeId!);
    });
    await this.envelopes.attempt(request.envelopeId!);
  }

  private async adopt(
    request: ClaimedSignatureRequest,
    assignment: ProviderAssignment,
  ): Promise<void> {
    const signerIds =
      request.signerIds ?? assignment.signers.map((signer) => signer.id);
    await this.store.complete(
      request,
      signerIds.map((signerId, index) => {
        const signer = assignment.signers.find((item) => item.id === signerId);
        return {
          idContracts: request.idContracts,
          envelopeId: request.envelopeId!,
          provider: SIGNATURE_PROVIDER_NAME,
          status: SignatureStatus.PENDING,
          signatureUrl: assignment.signingUrls.find(
            (item) => item.signerId === signerId,
          )?.url,
          signedByName: signer?.name,
          signedByEmail: signer?.email,
          providerSignerId: signerId,
          signerIndex: index,
          signerType: SIGNER_TYPES[index] ?? SignerType.OTHER,
        };
      }),
    );
    await this.dataSource
      .createQueryBuilder()
      .update(ContractsEntity)
      .set({
        status: ContractStatus.PENDING_SIGNATURE,
        sentVia: "signature_provider",
        sentAt: new Date(),
      })
      .where({
        idContracts: request.idContracts,
        status: ContractStatus.GENERATED,
      })
      .execute();
    this.logger.warn(
      `Contract ${request.idContracts}: adopted the envelope ${request.envelopeId} of an abandoned send.`,
    );

    await this.reconciler.execute(request.envelopeId!);
  }
}
