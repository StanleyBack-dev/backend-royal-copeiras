import { Repository } from "typeorm";
import { eventsErrors } from "../../../../common/exceptions/catalogs/events-errors.catalog";
import { AuthorizationService } from "../../../auth/services/authorization.service";
import { EventEntity } from "../../entities/event.entity";
import { EventRosterEntryEntity } from "../../entities/event-roster-entry.entity";
import { EventRosterStatus } from "../../enums/event-roster-status.enum";
import { GetEventRosterService } from "../../services/get/get-event-roster.service";

describe("GetEventRosterService", () => {
  let eventsRepository: jest.Mocked<Repository<EventEntity>>;
  let rosterRepository: jest.Mocked<Repository<EventRosterEntryEntity>>;
  let authorizationService: jest.Mocked<AuthorizationService>;
  let service: GetEventRosterService;

  beforeEach(() => {
    eventsRepository = {
      exists: jest.fn().mockResolvedValue(true),
    } as unknown as jest.Mocked<Repository<EventEntity>>;
    rosterRepository = {
      find: jest.fn().mockResolvedValue([
        {
          idEventRosterEntries: "entry-1",
          idEvents: "event-1",
          idBudgetItems: "item-1",
          idEmployees: "employee-1",
          eventDateIndex: 0,
          status: EventRosterStatus.CONFIRMED,
          isReserve: false,
          employee: { name: "Maria", email: "maria@example.com" },
          budgetItem: { description: "Copeira", position: { name: "Copeira" } },
          createdAt: new Date("2026-12-21T10:00:00Z"),
          updatedAt: new Date("2026-12-21T10:00:00Z"),
        },
      ]),
    } as unknown as jest.Mocked<Repository<EventRosterEntryEntity>>;

    authorizationService = {
      assertPageAccessForUserId: jest.fn().mockResolvedValue(undefined),
      hasPermissionForUserId: jest.fn().mockResolvedValue(true),
    } as unknown as jest.Mocked<AuthorizationService>;

    service = new GetEventRosterService(
      eventsRepository,
      rosterRepository,
      authorizationService,
    );
  });

  it("returns the event's entries with employee and position", async () => {
    const result = await service.execute("user-1", "event-1");

    expect(result.idEvents).toBe("event-1");
    expect(result.entries).toEqual([
      expect.objectContaining({
        employeeName: "Maria",
        employeeEmail: "maria@example.com",
        positionName: "Copeira",
        status: EventRosterStatus.CONFIRMED,
      }),
    ]);
  });

  it("rejects an unknown event", async () => {
    eventsRepository.exists.mockResolvedValue(false);

    await expect(service.execute("user-1", "event-x")).rejects.toThrow(
      eventsErrors.notFound.message,
    );
  });

  it("hides the contact from users who cannot read employees", async () => {
    authorizationService.hasPermissionForUserId.mockResolvedValue(false);

    const result = await service.execute("user-1", "event-1");

    expect(result.entries[0]).toMatchObject({
      employeeName: "Maria",
      employeeEmail: null,
      employeePhone: null,
    });
  });
});
