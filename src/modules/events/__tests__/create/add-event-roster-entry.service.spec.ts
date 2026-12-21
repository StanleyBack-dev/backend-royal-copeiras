import { Repository } from "typeorm";
import { eventsErrors } from "../../../../common/exceptions/catalogs/events-errors.catalog";
import { AuthorizationService } from "../../../auth/services/authorization.service";
import { BudgetItemsEntity } from "../../../budgets/entities/budget-items.entity";
import { BudgetItemType } from "../../../budgets/enums/budget-item-type.enum";
import { EmployeesEntity } from "../../../employees/entities/employees.entity";
import { EmployeeGender } from "../../../employees/enums/employee-gender.enum";
import { EventEntity } from "../../entities/event.entity";
import { EventRosterEntryEntity } from "../../entities/event-roster-entry.entity";
import { EventRosterStatus } from "../../enums/event-roster-status.enum";
import { EventStatus } from "../../enums/event-status.enum";
import { AddEventRosterEntryService } from "../../services/create/add-event-roster-entry.service";

const input = {
  idEvents: "event-1",
  idBudgetItems: "item-1",
  idEmployees: "employee-1",
};

describe("AddEventRosterEntryService", () => {
  let eventsRepository: jest.Mocked<Repository<EventEntity>>;
  let budgetItemsRepository: jest.Mocked<Repository<BudgetItemsEntity>>;
  let employeesRepository: jest.Mocked<Repository<EmployeesEntity>>;
  let rosterRepository: jest.Mocked<Repository<EventRosterEntryEntity>>;
  let authorizationService: jest.Mocked<AuthorizationService>;
  let service: AddEventRosterEntryService;

  beforeEach(() => {
    eventsRepository = {
      findOne: jest.fn().mockResolvedValue({
        idEvents: "event-1",
        idBudgets: "budget-1",
        status: EventStatus.SCHEDULED,
      }),
    } as unknown as jest.Mocked<Repository<EventEntity>>;

    budgetItemsRepository = {
      findOne: jest.fn().mockResolvedValue({
        idBudgetItems: "item-1",
        idBudgets: "budget-1",
        itemType: BudgetItemType.LABOR,
        description: "Copeira",
        eventDateIndex: 2,
        position: { allocatesStaff: true, name: "Copeira" },
      }),
    } as unknown as jest.Mocked<Repository<BudgetItemsEntity>>;

    employeesRepository = {
      findOne: jest.fn().mockResolvedValue({
        idEmployees: "employee-1",
        name: "Maria",
        isActive: true,
        gender: EmployeeGender.FEMALE,
      }),
    } as unknown as jest.Mocked<Repository<EmployeesEntity>>;

    rosterRepository = {
      exists: jest.fn().mockResolvedValue(false),
      create: jest.fn((entity) => entity),
      save: jest.fn((entity) =>
        Promise.resolve({ ...entity, idEventRosterEntries: "entry-1" }),
      ),
      findOne: jest.fn((options) =>
        Promise.resolve({
          idEventRosterEntries: options.where.idEventRosterEntries,
          idEvents: "event-1",
          idBudgetItems: "item-1",
          idEmployees: "employee-1",
          eventDateIndex: 2,
          status: EventRosterStatus.INVITED,
          isReserve: true,
          employee: { name: "Maria", phone: "11999999999" },
          budgetItem: { description: "Copeira", position: { name: "Copeira" } },
          createdAt: new Date("2026-12-21T10:00:00Z"),
          updatedAt: new Date("2026-12-21T10:00:00Z"),
        }),
      ),
    } as unknown as jest.Mocked<Repository<EventRosterEntryEntity>>;

    authorizationService = {
      assertPermissionForUserId: jest.fn().mockResolvedValue(undefined),
      hasPermissionForUserId: jest.fn().mockResolvedValue(true),
    } as unknown as jest.Mocked<AuthorizationService>;

    service = new AddEventRosterEntryService(
      eventsRepository,
      budgetItemsRepository,
      employeesRepository,
      rosterRepository,
      authorizationService,
    );
  });

  it("adds an invited entry on the line's day", async () => {
    const result = await service.execute("user-1", {
      ...input,
      isReserve: true,
      notes: "  chega 1h antes  ",
    });

    expect(rosterRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        eventDateIndex: 2,
        status: EventRosterStatus.INVITED,
        isReserve: true,
        notes: "chega 1h antes",
      }),
    );
    expect(result).toMatchObject({
      idEventRosterEntries: "entry-1",
      employeeName: "Maria",
      positionName: "Copeira",
      employeePhone: "11999999999",
      isReserve: true,
    });
  });

  it("rejects an employee already on the roster that day", async () => {
    rosterRepository.exists.mockResolvedValue(true);

    await expect(service.execute("user-1", input)).rejects.toThrow(
      eventsErrors.rosterEmployeeAlreadyOnDay.message,
    );
    expect(rosterRepository.save).not.toHaveBeenCalled();
  });

  it("maps a unique-index race to the same conflict", async () => {
    rosterRepository.save.mockRejectedValue({ code: "23505" });

    await expect(service.execute("user-1", input)).rejects.toThrow(
      eventsErrors.rosterEmployeeAlreadyOnDay.message,
    );
  });

  it("rejects a line from another event's budget", async () => {
    budgetItemsRepository.findOne.mockResolvedValue({
      idBudgetItems: "item-9",
      idBudgets: "other-budget",
    } as BudgetItemsEntity);

    await expect(service.execute("user-1", input)).rejects.toThrow(
      eventsErrors.rosterItemNotFound.message,
    );
  });

  it("rejects changes to a completed event", async () => {
    eventsRepository.findOne.mockResolvedValue({
      idEvents: "event-1",
      status: EventStatus.COMPLETED,
    } as EventEntity);

    await expect(service.execute("user-1", input)).rejects.toThrow(
      eventsErrors.rosterLocked.message,
    );
  });

  it("hides the contact from users who cannot read employees", async () => {
    authorizationService.hasPermissionForUserId.mockResolvedValue(false);

    const result = await service.execute("user-1", input);

    expect(result.employeePhone).toBeNull();
    expect(result.employeeEmail).toBeNull();
  });

  it("rejects a line that does not put people on the event", async () => {
    budgetItemsRepository.findOne.mockResolvedValue({
      idBudgetItems: "item-1",
      idBudgets: "budget-1",
      itemType: BudgetItemType.SUPPLY,
    } as BudgetItemsEntity);

    await expect(service.execute("user-1", input)).rejects.toThrow(
      eventsErrors.rosterItemNotStaffed.message,
    );
  });

  it("rejects an inactive employee", async () => {
    employeesRepository.findOne.mockResolvedValue({
      idEmployees: "employee-1",
      isActive: false,
    } as EmployeesEntity);

    await expect(service.execute("user-1", input)).rejects.toThrow(
      eventsErrors.employeeInactive.message,
    );
    expect(rosterRepository.save).not.toHaveBeenCalled();
  });

  it("requires the permission to manage events", async () => {
    authorizationService.assertPermissionForUserId.mockRejectedValue(
      new Error("forbidden"),
    );

    await expect(service.execute("user-1", input)).rejects.toThrow("forbidden");
    expect(rosterRepository.save).not.toHaveBeenCalled();
  });
});
