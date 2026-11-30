import { Injectable, Logger } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource, EntityManager } from "typeorm";
import { AppException } from "../../../common/exceptions/app-exception";
import { APP_ERRORS } from "../../../common/exceptions/app-errors.catalog";
import { ContractsEntity } from "../../contracts/entities/contracts.entity";
import { ContractStatus } from "../../contracts/enums/contract-status.enum";
import { SignatureEntity } from "../entities/signature.entity";
import { SignatureRequestEntity } from "../entities/signature-request.entity";
import { WebhookEventStatus } from "../enums/webhook-event-status.enum";
import { SignatureWebhookEvent } from "../interfaces/signature-webhook.interface";
import { applySignatureWebhook } from "../utils/apply-signature-webhook.util";
import { parseSignatureWebhook } from "../utils/parse-signature-webhook.util";
import { resolveContractStatus } from "../utils/resolve-contract-status.util";
import { ActivateSignedContractService } from "./activate-signed-contract.service";
import { SignatureWebhookInboxService } from "./signature-webhook-inbox.service";

type Outcome = WebhookEventStatus.PROCESSED | WebhookEventStatus.IGNORED;

const AWAITING_STATUSES = [
  ContractStatus.GENERATED,
  ContractStatus.PENDING_SIGNATURE,
];

/**
 * Applies a stored event in one transaction: signatures, contract, activation
 * (customer, event, payments) and the event itself, all or nothing.
 */
@Injectable()
export class ProcessSignatureWebhookService {
  private readonly logger = new Logger(ProcessSignatureWebhookService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly inbox: SignatureWebhookInboxService,
    private readonly activateSignedContractService: ActivateSignedContractService,
  ) {}

  async execute(id: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const stored = await this.inbox.lock(manager, id);
      const isDone =
        stored.status === WebhookEventStatus.PROCESSED ||
        stored.status === WebhookEventStatus.IGNORED;
      if (isDone) {
        return;
      }

      const outcome = await this.apply(
        manager,
        parseSignatureWebhook(stored.payload),
      );
      await this.inbox.finish(manager, id, outcome);
    });
  }

  private async apply(
    manager: EntityManager,
    event: SignatureWebhookEvent,
  ): Promise<Outcome> {
    if (!event.envelopeId) {
      return WebhookEventStatus.IGNORED;
    }

    const known = await manager.findOne(SignatureEntity, {
      where: { envelopeId: event.envelopeId },
    });
    if (!known) {
      await this.assertNotBeingSent(manager, event);
      return WebhookEventStatus.IGNORED;
    }

    // Locked before the signatures are read: events of the same contract are
    // applied one at a time, each seeing what the previous one left.
    const contract = await manager.findOne(ContractsEntity, {
      where: { idContracts: known.idContracts },
      lock: { mode: "pessimistic_write" },
    });
    const signatures = await manager.find(SignatureEntity, {
      where: { envelopeId: event.envelopeId },
      order: { signerIndex: "ASC" },
      lock: { mode: "pessimistic_write" },
    });

    const changed = applySignatureWebhook(signatures, event);
    await manager.save(SignatureEntity, signatures);

    if (changed && contract) {
      await this.updateContract(manager, contract, signatures);
    }

    return WebhookEventStatus.PROCESSED;
  }

  private async updateContract(
    manager: EntityManager,
    contract: ContractsEntity,
    signatures: SignatureEntity[],
  ): Promise<void> {
    const next = resolveContractStatus(signatures);
    if (!next) {
      return;
    }

    if (!AWAITING_STATUSES.includes(contract.status)) {
      this.logger.warn(
        `Contract ${contract.idContracts} is ${contract.status}; envelope outcome ${next} was recorded on the signatures only.`,
      );
      return;
    }

    if (!(await this.speaksForContract(manager, signatures, next))) {
      return;
    }

    contract.status = next;
    await manager.save(ContractsEntity, contract);
    this.logger.log(`Contract ${contract.idContracts} is now ${next}`);

    if (next === ContractStatus.SIGNED) {
      await this.activateSignedContractService.execute(
        contract.idContracts,
        manager,
      );
    }
  }

  /**
   * An older envelope of a contract sent again says nothing about the current
   * one. And a cancellation made here, to send again, is not a cancellation of
   * the contract.
   */
  private async speaksForContract(
    manager: EntityManager,
    signatures: SignatureEntity[],
    next: ContractStatus,
  ): Promise<boolean> {
    const [{ envelopeId, idContracts, idSignatureRequests }] = signatures;
    const latest = await manager.findOne(SignatureEntity, {
      where: { idContracts },
      order: { createdAt: "DESC" },
    });
    if (latest?.envelopeId !== envelopeId) {
      return false;
    }

    if (next !== ContractStatus.CANCELED || !idSignatureRequests) {
      return true;
    }

    return manager.existsBy(SignatureRequestEntity, {
      idSignatureRequests,
      isActive: true,
    });
  }

  /**
   * The event may arrive before the request that created its document has
   * finished saving. Failing makes the provider deliver it again later.
   */
  private async assertNotBeingSent(
    manager: EntityManager,
    event: SignatureWebhookEvent,
  ): Promise<void> {
    const matters =
      event.signerOutcome ||
      event.documentOutcome ||
      event.completedSigners.length > 0;
    if (!matters) {
      return;
    }

    const isBeingSent = await manager.existsBy(SignatureRequestEntity, {
      envelopeId: event.envelopeId,
      isActive: true,
    });
    if (isBeingSent) {
      throw AppException.from(APP_ERRORS.signatures.webhookNotReady, undefined);
    }
  }
}
