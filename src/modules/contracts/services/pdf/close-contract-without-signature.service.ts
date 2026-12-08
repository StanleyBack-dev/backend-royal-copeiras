import { Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";
import { AppException } from "../../../../common/exceptions/app-exception";
import { APP_ERRORS } from "../../../../common/exceptions/app-errors.catalog";
import { AuthPermission } from "../../../auth/enums/auth-permission.enum";
import { AuthorizationService } from "../../../auth/services/authorization.service";
import { ActivateSignedContractService } from "../../../signature/services/activate-signed-contract.service";
import { CancelEnvelopesService } from "../../../signature/services/cancel-envelopes.service";
import { ContractStatus } from "../../enums/contract-status.enum";
import { ContractsEntity } from "../../entities/contracts.entity";

/**
 * Contracts that may be closed without signature: the ones not sent yet, the
 * ones still waiting for signatures (old cases the client will never sign)
 * and the ones whose envelope expired or was rejected.
 */
const CLOSABLE_STATUSES = [
  ContractStatus.GENERATED,
  ContractStatus.PENDING_SIGNATURE,
  ContractStatus.EXPIRED,
  ContractStatus.REJECTED,
];

export interface CloseContractWithoutSignatureInput {
  idContracts: string;
}

@Injectable()
export class CloseContractWithoutSignatureService {
  constructor(
    private readonly authorizationService: AuthorizationService,
    private readonly activateSignedContractService: ActivateSignedContractService,
    private readonly cancelEnvelopesService: CancelEnvelopesService,
    private readonly dataSource: DataSource,
  ) {}

  async execute(
    userId: string,
    input: CloseContractWithoutSignatureInput,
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

      if (!CLOSABLE_STATUSES.includes(contract.status)) {
        throw AppException.from(
          APP_ERRORS.contracts.invalidStatusTransition,
          undefined,
        );
      }

      contract.status = ContractStatus.CLOSED_WITHOUT_SIGNATURE;
      contract.sentVia = "manual_close";
      contract.sentAt = new Date();
      await contractsRepo.save(contract);

      await this.activateSignedContractService.execute(
        contract.idContracts,
        manager,
      );

      return this.cancelEnvelopesService.scheduleForContract(
        manager,
        contract.idContracts,
      );
    });

    await this.cancelEnvelopesService.attemptAll(unwanted);
  }
}
