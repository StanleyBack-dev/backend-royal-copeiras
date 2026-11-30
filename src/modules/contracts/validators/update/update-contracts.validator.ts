import { EntityManager, Repository } from "typeorm";
import { AppException } from "../../../../common/exceptions/app-exception";
import { APP_ERRORS } from "../../../../common/exceptions/app-errors.catalog";
import { ContractsEntity } from "../../entities/contracts.entity";
import { ContractStatus } from "../../enums/contract-status.enum";
import { UpdateContractsInputDto } from "../../dtos/update/update-contracts-input.dto";
import {
  ContractPartySnapshot,
  sanitizeContractParty,
} from "../../interfaces/contract-party.interface";
import { parseContractDateOnly } from "../../utils/contract-date.util";
import { BudgetsEntity } from "../../../budgets/entities/budgets.entity";
import { BudgetStatus } from "../../../budgets/enums/budget-status.enum";

/**
 * Statuses in which the contract content (dates, body, template, notes and the
 * CONTRATADA snapshot) may still be edited. Mirrors the frontend rule
 * (`isNonDraftLocked`): once the contract leaves the draft it is frozen and the
 * only writes allowed are status transitions and send tracking.
 */
const CONTRACT_CONTENT_EDITABLE_STATUSES: ContractStatus[] = [
  ContractStatus.DRAFT,
];

/**
 * Statuses in which send tracking (`sentVia`/`sentAt`) may be recorded. Matches
 * the frontend, which only exposes the "send" actions on draft, generated and
 * pending-signature contracts.
 */
const CONTRACT_SEND_TRACKING_STATUSES: ContractStatus[] = [
  ContractStatus.DRAFT,
  ContractStatus.GENERATED,
  ContractStatus.PENDING_SIGNATURE,
];

const CONTRACT_ALLOWED_TRANSITIONS: Record<ContractStatus, ContractStatus[]> = {
  [ContractStatus.DRAFT]: [
    ContractStatus.GENERATED,
    ContractStatus.PENDING_SIGNATURE,
    ContractStatus.CANCELED,
    ContractStatus.EXPIRED,
  ],
  [ContractStatus.GENERATED]: [
    ContractStatus.PENDING_SIGNATURE,
    ContractStatus.SIGNED,
    ContractStatus.CLOSED_WITHOUT_SIGNATURE,
    ContractStatus.REJECTED,
    ContractStatus.CANCELED,
    ContractStatus.EXPIRED,
    ContractStatus.DRAFT,
  ],
  [ContractStatus.PENDING_SIGNATURE]: [
    ContractStatus.SIGNED,
    ContractStatus.CLOSED_WITHOUT_SIGNATURE,
    ContractStatus.REJECTED,
    ContractStatus.CANCELED,
    ContractStatus.EXPIRED,
    ContractStatus.GENERATED,
    ContractStatus.DRAFT,
  ],
  [ContractStatus.SIGNED]: [ContractStatus.CANCELED],
  [ContractStatus.CLOSED_WITHOUT_SIGNATURE]: [ContractStatus.CANCELED],
  [ContractStatus.REJECTED]: [
    ContractStatus.GENERATED,
    ContractStatus.CANCELED,
  ],
  [ContractStatus.EXPIRED]: [ContractStatus.GENERATED, ContractStatus.CANCELED],
  [ContractStatus.CANCELED]: [],
};

/** Runs in the same transaction: both are saved or none. */
export type ContractAfterSave = (
  saved: ContractsEntity,
  manager: EntityManager,
) => Promise<void>;

export class UpdateContractsValidator {
  /**
   * The contract is locked while it is validated and saved. Otherwise an edit
   * that started before a signature arrived would write the old status back.
   */
  static async validateAndUpdate(
    userId: string,
    input: UpdateContractsInputDto,
    contractsRepo: Repository<ContractsEntity>,
    afterSave?: ContractAfterSave,
  ): Promise<ContractsEntity> {
    if (!input.idContracts) {
      throw AppException.from(APP_ERRORS.contracts.idRequired, undefined);
    }

    return contractsRepo.manager.transaction((manager) =>
      this.updateLocked(input, manager, afterSave),
    );
  }

  private static async updateLocked(
    input: UpdateContractsInputDto,
    manager: EntityManager,
    afterSave?: ContractAfterSave,
  ): Promise<ContractsEntity> {
    const contractsRepo = manager.getRepository(ContractsEntity);
    const record = await contractsRepo.findOne({
      where: { idContracts: input.idContracts },
      lock: { mode: "pessimistic_write" },
    });

    if (!record) {
      throw AppException.from(APP_ERRORS.contracts.notFound, undefined);
    }

    const hasUpdateData = Object.entries(input).some(
      ([key, value]) => key !== "idContracts" && value !== undefined,
    );

    if (!hasUpdateData) {
      throw AppException.from(APP_ERRORS.contracts.noUpdateData, undefined);
    }

    if (input.status && input.status !== record.status) {
      const allowedNextStatuses =
        CONTRACT_ALLOWED_TRANSITIONS[record.status] ?? [];
      if (!allowedNextStatuses.includes(input.status)) {
        throw AppException.from(
          APP_ERRORS.contracts.invalidStatusTransition,
          undefined,
        );
      }
    }

    const hasContentUpdates = [
      input.effectiveDate,
      input.expiresAt,
      input.body,
      input.templateVersion,
      input.notes,
      input.contractor,
    ].some((value) => value !== undefined);

    if (
      hasContentUpdates &&
      !CONTRACT_CONTENT_EDITABLE_STATUSES.includes(record.status)
    ) {
      throw AppException.from(APP_ERRORS.contracts.editForbidden, undefined);
    }

    const hasSendTrackingUpdates =
      input.sentVia !== undefined || input.sentAt !== undefined;

    if (
      hasSendTrackingUpdates &&
      !CONTRACT_SEND_TRACKING_STATUSES.includes(record.status)
    ) {
      throw AppException.from(
        APP_ERRORS.contracts.sendTrackingForbidden,
        undefined,
      );
    }

    const isBeingCanceled =
      input.status === ContractStatus.CANCELED &&
      input.status !== record.status;

    record.status = input.status ?? record.status;
    record.effectiveDate = input.effectiveDate
      ? parseContractDateOnly(input.effectiveDate)
      : record.effectiveDate;
    record.expiresAt = input.expiresAt
      ? parseContractDateOnly(input.expiresAt)
      : record.expiresAt;
    record.body = input.body ?? record.body;
    record.templateVersion = input.templateVersion ?? record.templateVersion;
    record.sentVia = input.sentVia ?? record.sentVia;
    record.sentAt = input.sentAt ? new Date(input.sentAt) : record.sentAt;
    record.notes = input.notes ?? record.notes;

    if (input.contractor !== undefined) {
      record.contractSnapshot = this.applyContractorOverride(
        record.contractSnapshot,
        input.contractor,
      );
    }

    const saved = await contractsRepo.save(record);

    if (isBeingCanceled && record.idBudgets) {
      await this.cancelBudget(record.idBudgets, manager);
    }

    await afterSave?.(saved, manager);

    return saved;
  }

  private static async cancelBudget(
    idBudgets: string,
    manager: EntityManager,
  ): Promise<void> {
    const budgetsRepo = manager.getRepository(BudgetsEntity);
    const budget = await budgetsRepo.findOne({ where: { idBudgets } });

    if (budget) {
      budget.status = BudgetStatus.CANCELED;
      await budgetsRepo.save(budget);
    }
  }

  private static applyContractorOverride(
    snapshot: Record<string, unknown> | null | undefined,
    override: Partial<Record<keyof ContractPartySnapshot, unknown>>,
  ): Record<string, unknown> {
    const currentSnapshot = snapshot ?? {};
    const currentContractor = sanitizeContractParty(
      currentSnapshot.contractor as ContractPartySnapshot | undefined,
    );

    return {
      ...currentSnapshot,
      contractor: {
        ...currentContractor,
        ...sanitizeContractParty(override),
      },
    };
  }
}
