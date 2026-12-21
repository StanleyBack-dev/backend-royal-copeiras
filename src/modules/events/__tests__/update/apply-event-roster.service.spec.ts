import { DataSource, IsNull } from "typeorm";
import { eventsErrors } from "../../../../common/exceptions/catalogs/events-errors.catalog";
import { AuthorizationService } from "../../../auth/services/authorization.service";
import { EventEntity } from "../../entities/event.entity";
import { EventAssignmentEntity } from "../../entities/event-assignment.entity";
import { EventRosterEntryEntity } from "../../entities/event-roster-entry.entity";
import { EventStatus } from "../../enums/event-status.enum";
import { ApplyEventRosterService } from "../../services/update/apply-event-roster.service";

describe("ApplyEventRosterService", () => {
  let eventsRepo: { findOne: jest.Mock };
  let assignmentsRepo: { find: jest.Mock; update: jest.Mock };
  let rosterRepo: { find: jest.Mock };
  let authorizationService: jest.Mocked<AuthorizationService>;
  let service: ApplyEventRosterService;

  beforeEach(() => {
    eventsRepo = {
      findOne: jest.fn().mockResolvedValue({
        idEvents: "event-1",
        status: EventStatus.SCHEDULED,
      }),
    };
    assignmentsRepo = {
      find: jest.fn().mockResolvedValue([
        {
          idEventAssignments: "slot-1",
          idBudgetItems: "item-1",
          allocationIndex: 1,
          idEmployees: null,
          budgetItem: { eventDateIndex: 0 },
        },
        {
          idEventAssignments: "slot-2",
          idBudgetItems: "item-1",
          allocationIndex: 2,
          idEmployees: null,
          budgetItem: { eventDateIndex: 0 },
        },
      ]),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    rosterRepo = {
      find: jest.fn().mockResolvedValue([
        {
          idBudgetItems: "item-1",
          idEmployees: "employee-1",
          eventDateIndex: 0,
          createdAt: new Date("2026-12-21T10:00:00Z"),
          employee: { isActive: true },
        },
      ]),
    };

    const repos = new Map<unknown, unknown>([
      [EventEntity, eventsRepo],
      [EventAssignmentEntity, assignmentsRepo],
      [EventRosterEntryEntity, rosterRepo],
    ]);
    const dataSource = {
      transaction: jest.fn((work) =>
        work({ getRepository: (entity: unknown) => repos.get(entity) }),
      ),
    } as unknown as DataSource;

    authorizationService = {
      assertPermissionForUserId: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<AuthorizationService>;

    service = new ApplyEventRosterService(dataSource, authorizationService);
  });

  it("writes the confirmed holders into still-empty slots", async () => {
    const result = await service.execute("user-1", "event-1");

    expect(assignmentsRepo.update).toHaveBeenCalledTimes(1);
    expect(assignmentsRepo.update).toHaveBeenCalledWith(
      { idEventAssignments: "slot-1", idEmployees: IsNull() },
      { idEmployees: "employee-1" },
    );
    expect(result).toMatchObject({
      idEvents: "event-1",
      filledSlots: 1,
      openSlots: 1,
      withoutSlot: 0,
    });
    expect(eventsRepo.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ lock: { mode: "pessimistic_write" } }),
    );
  });

  it("asks only for confirmed holders", async () => {
    await service.execute("user-1", "event-1");

    expect(rosterRepo.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: "confirmed",
          isReserve: false,
        }),
      }),
    );
  });

  it("refuses a canceled event", async () => {
    eventsRepo.findOne.mockResolvedValue({
      idEvents: "event-1",
      status: EventStatus.CANCELED,
    });

    await expect(service.execute("user-1", "event-1")).rejects.toThrow(
      eventsErrors.rosterLocked.message,
    );
    expect(assignmentsRepo.update).not.toHaveBeenCalled();
  });

  it("requires the permission to manage events", async () => {
    authorizationService.assertPermissionForUserId.mockRejectedValue(
      new Error("forbidden"),
    );

    await expect(service.execute("user-1", "event-1")).rejects.toThrow(
      "forbidden",
    );
  });
});
