import { Repository } from "typeorm";
import { eventsErrors } from "../../../../common/exceptions/catalogs/events-errors.catalog";
import { AuthorizationService } from "../../../auth/services/authorization.service";
import { BudgetItemsEntity } from "../../../budgets/entities/budget-items.entity";
import { BudgetItemType } from "../../../budgets/enums/budget-item-type.enum";
import { EmployeeGender } from "../../../employees/enums/employee-gender.enum";
import { EventRosterEntryEntity } from "../../entities/event-roster-entry.entity";
import { EventRosterStatus } from "../../enums/event-roster-status.enum";
import { EventStatus } from "../../enums/event-status.enum";
import { UpdateEventRosterEntryService } from "../../services/update/update-event-roster-entry.service";

function buildEntry(
  eventStatus = EventStatus.SCHEDULED,
): EventRosterEntryEntity {
  return {
    idEventRosterEntries: "entry-1",
    idEvents: "event-1",
    idBudgetItems: "item-1",
    idEmployees: "employee-1",
    eventDateIndex: 0,
    status: EventRosterStatus.INVITED,
    isReserve: false,
    notes: "obs",
    event: { idBudgets: "budget-1", status: eventStatus },
    employee: { isActive: true, gender: EmployeeGender.FEMALE },
    createdAt: new Date("2026-12-21T10:00:00Z"),
    updatedAt: new Date("2026-12-21T10:00:00Z"),
  } as EventRosterEntryEntity;
}

describe("UpdateEventRosterEntryService", () => {
  let rosterRepository: jest.Mocked<Repository<EventRosterEntryEntity>>;
  let budgetItemsRepository: jest.Mocked<Repository<BudgetItemsEntity>>;
  let authorizationService: jest.Mocked<AuthorizationService>;
  let service: UpdateEventRosterEntryService;

  beforeEach(() => {
    rosterRepository = {
      findOne: jest.fn().mockResolvedValue(buildEntry()),
      save: jest.fn((entity) => Promise.resolve(entity)),
    } as unknown as jest.Mocked<Repository<EventRosterEntryEntity>>;

    budgetItemsRepository = {
      findOne: jest.fn().mockResolvedValue({
        idBudgetItems: "item-2",
        idBudgets: "budget-1",
        itemType: BudgetItemType.LABOR,
        description: "Garçonete",
        eventDateIndex: 0,
        position: { allocatesStaff: true, name: "Garçonete" },
      }),
    } as unknown as jest.Mocked<Repository<BudgetItemsEntity>>;

    authorizationService = {
      assertPermissionForUserId: jest.fn().mockResolvedValue(undefined),
      hasPermissionForUserId: jest.fn().mockResolvedValue(false),
    } as unknown as jest.Mocked<AuthorizationService>;

    service = new UpdateEventRosterEntryService(
      rosterRepository,
      budgetItemsRepository,
      authorizationService,
    );
  });

  it("changes only the fields sent and clears an empty note", async () => {
    const result = await service.execute("user-1", {
      idEventRosterEntries: "entry-1",
      status: EventRosterStatus.CONFIRMED,
      notes: "   ",
    });

    expect(result).toMatchObject({
      status: EventRosterStatus.CONFIRMED,
      isReserve: false,
      notes: null,
    });
  });

  it("rejects an update without data", async () => {
    await expect(
      service.execute("user-1", { idEventRosterEntries: "entry-1" }),
    ).rejects.toThrow(eventsErrors.noUpdateData.message);
  });

  it("rejects an unknown entry", async () => {
    rosterRepository.findOne.mockResolvedValue(null);

    await expect(
      service.execute("user-1", {
        idEventRosterEntries: "entry-x",
        isReserve: true,
      }),
    ).rejects.toThrow(eventsErrors.rosterEntryNotFound.message);
  });

  it("rejects changes on a canceled event", async () => {
    rosterRepository.findOne.mockResolvedValue(
      buildEntry(EventStatus.CANCELED),
    );

    await expect(
      service.execute("user-1", {
        idEventRosterEntries: "entry-1",
        status: EventRosterStatus.DECLINED,
      }),
    ).rejects.toThrow(eventsErrors.rosterLocked.message);
    expect(rosterRepository.save).not.toHaveBeenCalled();
  });

  it("treats explicit nulls as fields not sent", async () => {
    await expect(
      service.execute("user-1", {
        idEventRosterEntries: "entry-1",
        status: null,
        isReserve: null,
        notes: null,
      } as never),
    ).rejects.toThrow(eventsErrors.noUpdateData.message);

    const result = await service.execute("user-1", {
      idEventRosterEntries: "entry-1",
      isReserve: true,
      notes: null,
    } as never);
    expect(result).toMatchObject({ isReserve: true, notes: "obs" });
  });

  it("moves the person to another position of the same day", async () => {
    const result = await service.execute("user-1", {
      idEventRosterEntries: "entry-1",
      idBudgetItems: "item-2",
    });

    expect(result).toMatchObject({
      idBudgetItems: "item-2",
      positionName: "Garçonete",
      status: EventRosterStatus.INVITED,
    });
  });

  it("rejects a position of another event day", async () => {
    budgetItemsRepository.findOne.mockResolvedValue({
      idBudgetItems: "item-2",
      idBudgets: "budget-1",
      itemType: BudgetItemType.LABOR,
      eventDateIndex: 1,
      position: { allocatesStaff: true },
    } as BudgetItemsEntity);

    await expect(
      service.execute("user-1", {
        idEventRosterEntries: "entry-1",
        idBudgetItems: "item-2",
      }),
    ).rejects.toThrow(eventsErrors.rosterItemOtherDay.message);
    expect(rosterRepository.save).not.toHaveBeenCalled();
  });

  it("rejects a position whose gender does not match", async () => {
    budgetItemsRepository.findOne.mockResolvedValue({
      idBudgetItems: "item-2",
      idBudgets: "budget-1",
      itemType: BudgetItemType.LABOR,
      description: "Auxiliar",
      serviceGender: "masculine",
      eventDateIndex: 0,
      position: { allocatesStaff: true },
    } as BudgetItemsEntity);

    await expect(
      service.execute("user-1", {
        idEventRosterEntries: "entry-1",
        idBudgetItems: "item-2",
      }),
    ).rejects.toThrow(eventsErrors.employeeGenderMismatch.message);
  });

  it("requires the permission to manage events", async () => {
    authorizationService.assertPermissionForUserId.mockRejectedValue(
      new Error("forbidden"),
    );

    await expect(
      service.execute("user-1", {
        idEventRosterEntries: "entry-1",
        isReserve: true,
      }),
    ).rejects.toThrow("forbidden");
    expect(rosterRepository.save).not.toHaveBeenCalled();
  });
});
