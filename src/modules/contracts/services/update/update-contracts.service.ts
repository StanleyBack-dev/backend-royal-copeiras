import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { AuthPermission } from "../../../auth/enums/auth-permission.enum";
import { AuthorizationService } from "../../../auth/services/authorization.service";
import { ContractsEntity } from "../../entities/contracts.entity";
import { UpdateContractsInputDto } from "../../dtos/update/update-contracts-input.dto";
import { UpdateContractsResponseDto } from "../../dtos/update/update-contracts-response.dto";
import { IContract } from "../../interface/contract.interface";
import { UpdateContractsValidator } from "../../validators/update/update-contracts.validator";
import { CancelEnvelopesService } from "../../../signature/services/cancel-envelopes.service";
import { ContractStatus } from "../../enums/contract-status.enum";

/**
 * Statuses in which nobody must be able to sign what was sent before. A draft
 * is one of them: its content may change.
 */
const ENVELOPE_UNWANTED_STATUSES = [
  ContractStatus.DRAFT,
  ContractStatus.CANCELED,
  ContractStatus.REJECTED,
  ContractStatus.EXPIRED,
  ContractStatus.CLOSED_WITHOUT_SIGNATURE,
];

@Injectable()
export class UpdateContractsService {
  constructor(
    @InjectRepository(ContractsEntity)
    private readonly contractsRepository: Repository<ContractsEntity>,
    private readonly authorizationService: AuthorizationService,
    private readonly cancelEnvelopesService: CancelEnvelopesService,
  ) {}

  async execute(
    userId: string,
    input: UpdateContractsInputDto,
  ): Promise<IContract> {
    await this.authorizationService.assertPermissionForUserId(
      userId,
      AuthPermission.MANAGE_BUDGETS,
    );

    let unwantedEnvelopes: string[] = [];
    const updated = await UpdateContractsValidator.validateAndUpdate(
      userId,
      input,
      this.contractsRepository,
      async (saved, manager) => {
        if (ENVELOPE_UNWANTED_STATUSES.includes(saved.status)) {
          unwantedEnvelopes =
            await this.cancelEnvelopesService.scheduleForContract(
              manager,
              saved.idContracts,
            );
        }
      },
    );
    await this.cancelEnvelopesService.attemptAll(unwantedEnvelopes);

    return UpdateContractsResponseDto.fromEntity(updated);
  }
}
