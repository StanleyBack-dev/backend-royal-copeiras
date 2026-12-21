import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { AuthorizationService } from "../../../auth/services/authorization.service";
import { AuthPermission } from "../../../auth/enums/auth-permission.enum";
import { AppException } from "../../../../common/exceptions/app-exception";
import { APP_ERRORS } from "../../../../common/exceptions/app-errors.catalog";
import { BudgetItemsEntity } from "../../../budgets/entities/budget-items.entity";
import { EmployeesEntity } from "../../../employees/entities/employees.entity";
import { EventEntity } from "../../entities/event.entity";
import { EventRosterEntryEntity } from "../../entities/event-roster-entry.entity";
import { EventRosterStatus } from "../../enums/event-roster-status.enum";
import { AddEventRosterEntryInputDto } from "../../dtos/create/add-event-roster-entry-input.dto";
import { EventRosterEntryResponseDto } from "../../dtos/get/event-roster-entry-response.dto";
import {
  assertEmployeeCanStaffItem,
  assertEventAcceptsStaffing,
  assertItemIsStaffingLineOfEvent,
} from "../../validators/staffing/event-staffing.rules";
import { loadRosterEntryOrFail } from "../internal/event-roster-entry-loader";
import { isUniqueViolation } from "../../../../common/exceptions/is-unique-violation.util";

@Injectable()
export class AddEventRosterEntryService {
  constructor(
    @InjectRepository(EventEntity)
    private readonly eventsRepository: Repository<EventEntity>,
    @InjectRepository(BudgetItemsEntity)
    private readonly budgetItemsRepository: Repository<BudgetItemsEntity>,
    @InjectRepository(EmployeesEntity)
    private readonly employeesRepository: Repository<EmployeesEntity>,
    @InjectRepository(EventRosterEntryEntity)
    private readonly rosterRepository: Repository<EventRosterEntryEntity>,
    private readonly authorizationService: AuthorizationService,
  ) {}

  async execute(
    userId: string,
    input: AddEventRosterEntryInputDto,
  ): Promise<EventRosterEntryResponseDto> {
    await this.authorizationService.assertPermissionForUserId(
      userId,
      AuthPermission.MANAGE_BUDGETS,
    );

    const event = await this.eventsRepository.findOne({
      where: { idEvents: input.idEvents },
    });
    assertEventAcceptsStaffing(event);

    const budgetItem = await this.budgetItemsRepository.findOne({
      where: { idBudgetItems: input.idBudgetItems },
      relations: { position: true },
    });
    assertItemIsStaffingLineOfEvent(budgetItem, event);

    const employee = await this.employeesRepository.findOne({
      where: { idEmployees: input.idEmployees },
    });
    assertEmployeeCanStaffItem(employee, budgetItem);

    const eventDateIndex = budgetItem.eventDateIndex ?? 0;
    const alreadyOnDay = await this.rosterRepository.exists({
      where: {
        idEvents: event.idEvents,
        idEmployees: employee.idEmployees,
        eventDateIndex,
      },
    });
    if (alreadyOnDay) {
      throw AppException.from(
        APP_ERRORS.events.rosterEmployeeAlreadyOnDay,
        undefined,
      );
    }

    let saved: EventRosterEntryEntity;
    try {
      saved = await this.rosterRepository.save(
        this.rosterRepository.create({
          idEvents: event.idEvents,
          idBudgetItems: budgetItem.idBudgetItems,
          idEmployees: employee.idEmployees,
          eventDateIndex,
          status: EventRosterStatus.INVITED,
          isReserve: input.isReserve ?? false,
          notes: input.notes?.trim() || null,
        }),
      );
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw AppException.from(
          APP_ERRORS.events.rosterEmployeeAlreadyOnDay,
          undefined,
        );
      }
      throw error;
    }

    const complete = await loadRosterEntryOrFail(
      this.rosterRepository,
      saved.idEventRosterEntries,
    );
    const includeContact =
      await this.authorizationService.hasPermissionForUserId(
        userId,
        AuthPermission.READ_EMPLOYEES,
      );
    return EventRosterEntryResponseDto.fromEntity(complete, includeContact);
  }
}
