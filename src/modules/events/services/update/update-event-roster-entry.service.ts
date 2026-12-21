import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { AuthorizationService } from "../../../auth/services/authorization.service";
import { AuthPermission } from "../../../auth/enums/auth-permission.enum";
import { AppException } from "../../../../common/exceptions/app-exception";
import { APP_ERRORS } from "../../../../common/exceptions/app-errors.catalog";
import { BudgetItemsEntity } from "../../../budgets/entities/budget-items.entity";
import { EventRosterEntryEntity } from "../../entities/event-roster-entry.entity";
import { UpdateEventRosterEntryInputDto } from "../../dtos/update/update-event-roster-entry-input.dto";
import { EventRosterEntryResponseDto } from "../../dtos/get/event-roster-entry-response.dto";
import {
  assertEmployeeCanStaffItem,
  assertEventAcceptsStaffing,
  assertItemIsStaffingLineOfEvent,
} from "../../validators/staffing/event-staffing.rules";
import { loadRosterEntryOrFail } from "../internal/event-roster-entry-loader";

@Injectable()
export class UpdateEventRosterEntryService {
  constructor(
    @InjectRepository(EventRosterEntryEntity)
    private readonly rosterRepository: Repository<EventRosterEntryEntity>,
    @InjectRepository(BudgetItemsEntity)
    private readonly budgetItemsRepository: Repository<BudgetItemsEntity>,
    private readonly authorizationService: AuthorizationService,
  ) {}

  async execute(
    userId: string,
    input: UpdateEventRosterEntryInputDto,
  ): Promise<EventRosterEntryResponseDto> {
    await this.authorizationService.assertPermissionForUserId(
      userId,
      AuthPermission.MANAGE_BUDGETS,
    );

    // GraphQL lets nullable fields arrive as an explicit null: it means
    // "not sent", never "store null" (the columns are NOT NULL).
    const { idBudgetItems, status, isReserve, notes } = input;
    if (
      idBudgetItems == null &&
      status == null &&
      isReserve == null &&
      notes == null
    ) {
      throw AppException.from(APP_ERRORS.events.noUpdateData, undefined);
    }

    const entry = await loadRosterEntryOrFail(
      this.rosterRepository,
      input.idEventRosterEntries,
    );
    assertEventAcceptsStaffing(entry.event);

    if (idBudgetItems != null && idBudgetItems !== entry.idBudgetItems) {
      await this.moveToItem(entry, idBudgetItems);
    }
    if (status != null) {
      entry.status = status;
    }
    if (isReserve != null) {
      entry.isReserve = isReserve;
    }
    if (notes != null) {
      entry.notes = notes.trim() || null;
    }

    const saved = await this.rosterRepository.save(entry);
    const includeContact =
      await this.authorizationService.hasPermissionForUserId(
        userId,
        AuthPermission.READ_EMPLOYEES,
      );
    return EventRosterEntryResponseDto.fromEntity(saved, includeContact);
  }

  /**
   * Changes the position, keeping the invitation status. The new line must be
   * a staffing line of the same event day, so the per-day rule still holds.
   */
  private async moveToItem(
    entry: EventRosterEntryEntity,
    idBudgetItems: string,
  ): Promise<void> {
    const budgetItem = await this.budgetItemsRepository.findOne({
      where: { idBudgetItems },
      relations: { position: true },
    });
    assertItemIsStaffingLineOfEvent(budgetItem, entry.event);

    if ((budgetItem.eventDateIndex ?? 0) !== entry.eventDateIndex) {
      throw AppException.from(APP_ERRORS.events.rosterItemOtherDay, undefined);
    }

    assertEmployeeCanStaffItem(entry.employee, budgetItem);

    entry.idBudgetItems = budgetItem.idBudgetItems;
    entry.budgetItem = budgetItem;
  }
}
