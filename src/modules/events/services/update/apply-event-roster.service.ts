import { Injectable } from "@nestjs/common";
import { DataSource, IsNull } from "typeorm";
import { AuthorizationService } from "../../../auth/services/authorization.service";
import { AuthPermission } from "../../../auth/enums/auth-permission.enum";
import { EventEntity } from "../../entities/event.entity";
import { EventAssignmentEntity } from "../../entities/event-assignment.entity";
import { EventRosterEntryEntity } from "../../entities/event-roster-entry.entity";
import { EventRosterStatus } from "../../enums/event-roster-status.enum";
import { ApplyEventRosterResponseDto } from "../../dtos/update/apply-event-roster-response.dto";
import { assertEventAcceptsStaffing } from "../../validators/staffing/event-staffing.rules";
import { planRosterApplication } from "../../validators/staffing/plan-roster-application";

/**
 * Puts the confirmed holders of the pre-event roster into the empty paid
 * slots of their position. The payment stays at zero, to be entered on the
 * team tab.
 */
@Injectable()
export class ApplyEventRosterService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly authorizationService: AuthorizationService,
  ) {}

  async execute(
    userId: string,
    idEvents: string,
  ): Promise<ApplyEventRosterResponseDto> {
    await this.authorizationService.assertPermissionForUserId(
      userId,
      AuthPermission.MANAGE_BUDGETS,
    );

    return this.dataSource.transaction(async (manager) => {
      const event = await manager.getRepository(EventEntity).findOne({
        where: { idEvents },
        // Two applies of the same event run one after the other.
        lock: { mode: "pessimistic_write" },
      });
      assertEventAcceptsStaffing(event);

      const assignmentsRepo = manager.getRepository(EventAssignmentEntity);
      const slots = await assignmentsRepo.find({
        where: { idEvents, isActive: true },
        relations: { budgetItem: true },
      });
      const holders = await manager.getRepository(EventRosterEntryEntity).find({
        where: {
          idEvents,
          status: EventRosterStatus.CONFIRMED,
          isReserve: false,
        },
        relations: { employee: true },
      });

      const plan = planRosterApplication(
        slots.map((slot) => ({
          idEventAssignments: slot.idEventAssignments,
          idBudgetItems: slot.idBudgetItems,
          eventDateIndex: slot.budgetItem?.eventDateIndex ?? 0,
          allocationIndex: slot.allocationIndex,
          idEmployees: slot.idEmployees,
        })),
        holders.map((holder) => ({
          idBudgetItems: holder.idBudgetItems,
          idEmployees: holder.idEmployees,
          eventDateIndex: holder.eventDateIndex,
          createdAt: holder.createdAt,
          employeeActive: holder.employee?.isActive === true,
        })),
      );

      for (const fill of plan.fills) {
        // Only a slot still empty is written: a person picked by hand on
        // the team tab meanwhile is kept.
        await assignmentsRepo.update(
          {
            idEventAssignments: fill.idEventAssignments,
            idEmployees: IsNull(),
          },
          { idEmployees: fill.idEmployees },
        );
      }

      return ApplyEventRosterResponseDto.fromPlan(idEvents, plan);
    });
  }
}
