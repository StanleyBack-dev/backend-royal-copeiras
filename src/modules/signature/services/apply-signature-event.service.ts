import { Injectable, Logger } from "@nestjs/common";
import { EntityManager } from "typeorm";
import { ContractsEntity } from "../../contracts/entities/contracts.entity";
import { ContractStatus } from "../../contracts/enums/contract-status.enum";
import { SignatureCancellationEntity } from "../entities/signature-cancellation.entity";
import { SignatureEntity } from "../entities/signature.entity";
import { SignatureStatus } from "../enums/signature-status.enum";
import { SignatureWebhookEvent } from "../interfaces/signature-webhook.interface";
import { applySignatureWebhook } from "../utils/apply-signature-webhook.util";
import { resolveContractStatus } from "../utils/resolve-contract-status.util";
import { ActivateSignedContractService } from "./activate-signed-contract.service";

const AWAITING_STATUSES = [
  ContractStatus.GENERATED,
  ContractStatus.PENDING_SIGNATURE,
];

/**
 * What the provider says about an envelope, applied to signatures and contract
 * (with its customer, event and payments) inside the caller's transaction. The
 * source may be a webhook or a question made to the provider.
 */
@Injectable()
export class ApplySignatureEventService {
  private readonly logger = new Logger(ApplySignatureEventService.name);

  constructor(
    private readonly activateSignedContractService: ActivateSignedContractService,
  ) {}

  /** False when the envelope is not one of ours. */
  async execute(
    manager: EntityManager,
    event: SignatureWebhookEvent,
  ): Promise<boolean> {
    const known = await manager.findOne(SignatureEntity, {
      where: { envelopeId: event.envelopeId },
    });
    if (!known) {
      return false;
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

    if (contract && (changed || this.isLeftBehind(contract, event))) {
      await this.updateContract(manager, contract, signatures);
    }

    return true;
  }

  /**
   * Signatures complete but contract still waiting, as a crash could leave
   * before both were saved together. The stored signatures are not enough to
   * conclude it: the provider has to say that the document is signed.
   */
  private isLeftBehind(
    contract: ContractsEntity,
    event: SignatureWebhookEvent,
  ): boolean {
    return (
      contract.status === ContractStatus.PENDING_SIGNATURE &&
      event.documentOutcome === SignatureStatus.SIGNED
    );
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

    if (!(await this.speaksForContract(manager, signatures))) {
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
   * one, and neither does an envelope we decided to cancel: its content may
   * not be the contract's anymore.
   */
  private async speaksForContract(
    manager: EntityManager,
    signatures: SignatureEntity[],
  ): Promise<boolean> {
    const [{ envelopeId, idContracts }] = signatures;
    const latest = await manager.findOne(SignatureEntity, {
      where: { idContracts },
      order: { createdAt: "DESC" },
    });
    if (latest?.envelopeId !== envelopeId) {
      return false;
    }

    return !(await manager.existsBy(SignatureCancellationEntity, {
      envelopeId,
    }));
  }
}
