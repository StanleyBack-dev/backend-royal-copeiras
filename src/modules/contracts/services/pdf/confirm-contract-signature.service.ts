import { Injectable } from "@nestjs/common";
import { DataSource, EntityManager } from "typeorm";
import { AppException } from "../../../../common/exceptions/app-exception";
import { APP_ERRORS } from "../../../../common/exceptions/app-errors.catalog";
import { AuthPermission } from "../../../auth/enums/auth-permission.enum";
import { AuthorizationService } from "../../../auth/services/authorization.service";
import { SignatureStatus } from "../../../signature/enums/signature-status.enum";
import { ActivateSignedContractService } from "../../../signature/services/activate-signed-contract.service";
import { CancelEnvelopesService } from "../../../signature/services/cancel-envelopes.service";
import { ContractStatus } from "../../enums/contract-status.enum";
import { ContractsEntity } from "../../entities/contracts.entity";

export interface ConfirmContractSignatureInput {
  idContracts: string;
}

/**
 * A contract sent more than once (before sends were idempotent) may have an
 * older envelope signed by everyone while the latest one is still pending:
 * the webhook only listens to the latest envelope, so the contract stayed
 * pending. Confirming it applies the outcome of the completed envelope, the
 * same way the webhook does, and cancels the envelopes still pending.
 */
@Injectable()
export class ConfirmContractSignatureService {
  constructor(
    private readonly authorizationService: AuthorizationService,
    private readonly activateSignedContractService: ActivateSignedContractService,
    private readonly cancelEnvelopesService: CancelEnvelopesService,
    private readonly dataSource: DataSource,
  ) {}

  async execute(
    userId: string,
    input: ConfirmContractSignatureInput,
  ): Promise<void> {
    await this.authorizationService.assertPermissionForUserId(
      userId,
      AuthPermission.MANAGE_BUDGETS,
    );

    const unwanted = await this.dataSource.transaction(async (manager) => {
      const contractsRepo = manager.getRepository(ContractsEntity);

      const contract = await contractsRepo.findOne({
        where: { idContracts: input.idContracts },
        // Serializes with the signature webhook, which locks the same row.
        lock: { mode: "pessimistic_write" },
      });

      if (!contract) {
        throw AppException.from(APP_ERRORS.contracts.notFound, undefined);
      }

      if (contract.status !== ContractStatus.PENDING_SIGNATURE) {
        throw AppException.from(
          APP_ERRORS.contracts.invalidStatusTransition,
          undefined,
        );
      }

      if (!(await this.hasCompletedEnvelope(manager, contract.idContracts))) {
        throw AppException.from(
          APP_ERRORS.signatures.noCompletedEnvelope,
          undefined,
        );
      }

      contract.status = ContractStatus.SIGNED;
      await contractsRepo.save(contract);

      await this.activateSignedContractService.execute(
        contract.idContracts,
        manager,
      );

      // Only the envelopes with a pending signer: the completed one stays.
      return this.cancelEnvelopesService.scheduleForContract(
        manager,
        contract.idContracts,
      );
    });

    await this.cancelEnvelopesService.attemptAll(unwanted);
  }

  /** An envelope every signer signed, that we never decided to cancel. */
  private async hasCompletedEnvelope(
    manager: EntityManager,
    idContracts: string,
  ): Promise<boolean> {
    const rows: unknown[] = await manager.query(
      `
        SELECT s.envelope_id FROM tb_signatures s
        WHERE s.idtb_contracts = $1
          AND NOT EXISTS (
            SELECT 1 FROM tb_signature_cancellations c
            WHERE c.envelope_id = s.envelope_id
          )
        GROUP BY s.envelope_id
        HAVING bool_and(s.status = $2)
        LIMIT 1
      `,
      [idContracts, SignatureStatus.SIGNED],
    );

    return rows.length > 0;
  }
}
