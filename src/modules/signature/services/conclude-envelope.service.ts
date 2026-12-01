import { Inject, Injectable, Logger } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource, EntityManager } from "typeorm";
import { ContractsEntity } from "../../contracts/entities/contracts.entity";
import { ContractStatus } from "../../contracts/enums/contract-status.enum";
import type { ISignatureProvider } from "../contracts/signature-provider.contract";
import { SIGNATURE_PROVIDER_TOKEN } from "../contracts/signature.tokens";
import { SignatureCancellationEntity } from "../entities/signature-cancellation.entity";
import { SignatureEntity } from "../entities/signature.entity";
import { SignatureStatus } from "../enums/signature-status.enum";
import {
  ConcludeEnvelopeProblem,
  ConcludeEnvelopeReport,
} from "../interfaces/conclude-envelope.interface";
import { ActivateSignedContractService } from "./activate-signed-contract.service";

/**
 * Concludes a contract by an envelope that is not its latest one, which the
 * webhooks never do: the contract was sent twice by accident and everybody
 * signed the earlier send. Somebody has to choose the envelope and to have
 * checked that its document is the one of the contract.
 *
 * The other envelopes stay as they are: nothing is cancelled at the provider.
 */
@Injectable()
export class ConcludeEnvelopeService {
  private readonly logger = new Logger(ConcludeEnvelopeService.name);

  constructor(
    @Inject(SIGNATURE_PROVIDER_TOKEN)
    private readonly signatureProvider: ISignatureProvider,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly activateSignedContractService: ActivateSignedContractService,
  ) {}

  /** Only reports, unless `apply`. Running it again changes nothing. */
  async execute(
    envelopeId: string,
    apply = false,
  ): Promise<ConcludeEnvelopeReport> {
    // Outside of the transaction: no row stays locked during the call.
    const state = await this.signatureProvider.findDocumentState(envelopeId);
    const providerProblems: ConcludeEnvelopeProblem[] = !state
      ? ["notFoundAtProvider"]
      : state.documentOutcome !== SignatureStatus.SIGNED
        ? ["notSignedAtProvider"]
        : [];

    return this.dataSource.transaction(async (manager) => {
      const known = await manager.findOne(SignatureEntity, {
        where: { envelopeId },
      });
      if (!known) {
        return this.report(envelopeId, [...providerProblems, "unknown"]);
      }

      const contract = await manager.findOne(ContractsEntity, {
        where: { idContracts: known.idContracts },
        lock: { mode: "pessimistic_write" },
      });
      const problems = [
        ...providerProblems,
        ...(await this.findStoredProblems(manager, envelopeId, contract)),
      ];

      if (!contract || problems.length > 0 || !apply) {
        return this.report(envelopeId, problems, contract);
      }

      contract.status = ContractStatus.SIGNED;
      await manager.save(ContractsEntity, contract);
      await this.activateSignedContractService.execute(
        contract.idContracts,
        manager,
      );
      this.logger.warn(
        `Contract ${contract.idContracts} was concluded by envelope ${envelopeId} on request`,
      );

      return { ...this.report(envelopeId, [], contract), concluded: true };
    });
  }

  private async findStoredProblems(
    manager: EntityManager,
    envelopeId: string,
    contract: ContractsEntity | null,
  ): Promise<ConcludeEnvelopeProblem[]> {
    const problems: ConcludeEnvelopeProblem[] = [];

    if (contract?.status !== ContractStatus.PENDING_SIGNATURE) {
      problems.push("contractNotPending");
    }

    const signatures = await manager.find(SignatureEntity, {
      where: { envelopeId },
    });
    if (signatures.some((item) => item.status !== SignatureStatus.SIGNED)) {
      problems.push("signaturesIncomplete");
    }

    if (await manager.existsBy(SignatureCancellationEntity, { envelopeId })) {
      problems.push("cancellationDecided");
    }

    return problems;
  }

  private report(
    envelopeId: string,
    problems: ConcludeEnvelopeProblem[],
    contract?: ContractsEntity | null,
  ): ConcludeEnvelopeReport {
    return {
      envelopeId,
      idContracts: contract?.idContracts,
      contractStatus: contract?.status,
      problems,
      concluded: false,
    };
  }
}
