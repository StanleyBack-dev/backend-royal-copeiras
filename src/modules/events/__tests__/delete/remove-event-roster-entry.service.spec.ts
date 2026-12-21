import { Repository } from "typeorm";
import { eventsErrors } from "../../../../common/exceptions/catalogs/events-errors.catalog";
import { AuthorizationService } from "../../../auth/services/authorization.service";
import { EventRosterEntryEntity } from "../../entities/event-roster-entry.entity";
import { EventStatus } from "../../enums/event-status.enum";
import { RemoveEventRosterEntryService } from "../../services/delete/remove-event-roster-entry.service";

describe("RemoveEventRosterEntryService", () => {
  let rosterRepository: jest.Mocked<Repository<EventRosterEntryEntity>>;
  let authorizationService: jest.Mocked<AuthorizationService>;
  let service: RemoveEventRosterEntryService;

  beforeEach(() => {
    rosterRepository = {
      findOne: jest.fn().mockResolvedValue({
        idEventRosterEntries: "entry-1",
        event: { status: EventStatus.IN_PROGRESS },
      }),
      delete: jest.fn().mockResolvedValue({ affected: 1 }),
    } as unknown as jest.Mocked<Repository<EventRosterEntryEntity>>;

    authorizationService = {
      assertPermissionForUserId: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<AuthorizationService>;

    service = new RemoveEventRosterEntryService(
      rosterRepository,
      authorizationService,
    );
  });

  it("removes the entry of an open event", async () => {
    await service.execute("user-1", "entry-1");

    expect(rosterRepository.delete).toHaveBeenCalledWith({
      idEventRosterEntries: "entry-1",
    });
  });

  it("keeps the roster of a completed event", async () => {
    rosterRepository.findOne.mockResolvedValue({
      idEventRosterEntries: "entry-1",
      event: { status: EventStatus.COMPLETED },
    } as EventRosterEntryEntity);

    await expect(service.execute("user-1", "entry-1")).rejects.toThrow(
      eventsErrors.rosterLocked.message,
    );
    expect(rosterRepository.delete).not.toHaveBeenCalled();
  });

  it("requires the permission to manage events", async () => {
    authorizationService.assertPermissionForUserId.mockRejectedValue(
      new Error("forbidden"),
    );

    await expect(service.execute("user-1", "entry-1")).rejects.toThrow(
      "forbidden",
    );
    expect(rosterRepository.delete).not.toHaveBeenCalled();
  });
});
