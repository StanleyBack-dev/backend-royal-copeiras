import { RESPONSE_MESSAGES } from "../../../../common/responses/catalogs/response-messages.catalog";
import { AddEventRosterEntryResolver } from "../../resolvers/create/add-event-roster-entry.resolver";
import { RemoveEventRosterEntryResolver } from "../../resolvers/delete/remove-event-roster-entry.resolver";
import { GetEventRosterResolver } from "../../resolvers/get/get-event-roster.resolver";
import { UpdateEventRosterEntryResolver } from "../../resolvers/update/update-event-roster-entry.resolver";
import { AddEventRosterEntryService } from "../../services/create/add-event-roster-entry.service";
import { RemoveEventRosterEntryService } from "../../services/delete/remove-event-roster-entry.service";
import { GetEventRosterService } from "../../services/get/get-event-roster.service";
import { UpdateEventRosterEntryService } from "../../services/update/update-event-roster-entry.service";
import { ApplyEventRosterResolver } from "../../resolvers/update/apply-event-roster.resolver";
import { ApplyEventRosterService } from "../../services/update/apply-event-roster.service";
import { SendEventRosterEmailResolver } from "../../resolvers/share/send-event-roster-email.resolver";
import { SendEventRosterEmailService } from "../../services/share/send-event-roster-email.service";

const user = { idUsers: "user-1" };
const entry = { idEventRosterEntries: "entry-1" };

describe("event roster resolvers", () => {
  it("returns the roster of the event", async () => {
    const roster = { idEvents: "event-1", entries: [entry] };
    const service = {
      execute: jest.fn().mockResolvedValue(roster),
    } as unknown as GetEventRosterService;

    const response = await new GetEventRosterResolver(service).getEventRoster(
      user,
      { idEvents: "event-1" },
    );

    expect(service.execute).toHaveBeenCalledWith("user-1", "event-1");
    expect(response).toMatchObject({
      success: true,
      code: RESPONSE_MESSAGES.events.rosterLoaded.code,
      data: roster,
    });
  });

  it("adds an entry for the current user", async () => {
    const input = {
      idEvents: "event-1",
      idBudgetItems: "item-1",
      idEmployees: "employee-1",
    };
    const service = {
      execute: jest.fn().mockResolvedValue(entry),
    } as unknown as AddEventRosterEntryService;

    const response = await new AddEventRosterEntryResolver(
      service,
    ).addEventRosterEntry(user, input);

    expect(service.execute).toHaveBeenCalledWith("user-1", input);
    expect(response).toMatchObject({
      code: RESPONSE_MESSAGES.events.rosterEntryAdded.code,
      data: entry,
    });
  });

  it("updates an entry for the current user", async () => {
    const input = { idEventRosterEntries: "entry-1", isReserve: true };
    const service = {
      execute: jest.fn().mockResolvedValue(entry),
    } as unknown as UpdateEventRosterEntryService;

    const response = await new UpdateEventRosterEntryResolver(
      service,
    ).updateEventRosterEntry(user, input);

    expect(service.execute).toHaveBeenCalledWith("user-1", input);
    expect(response).toMatchObject({
      code: RESPONSE_MESSAGES.events.rosterEntryUpdated.code,
      data: entry,
    });
  });

  it("removes an entry for the current user", async () => {
    const service = {
      execute: jest.fn().mockResolvedValue(undefined),
    } as unknown as RemoveEventRosterEntryService;

    const response = await new RemoveEventRosterEntryResolver(
      service,
    ).removeEventRosterEntry(user, { idEventRosterEntries: "entry-1" });

    expect(service.execute).toHaveBeenCalledWith("user-1", "entry-1");
    expect(response).toEqual({
      success: true,
      message: RESPONSE_MESSAGES.events.rosterEntryRemoved.message,
      code: RESPONSE_MESSAGES.events.rosterEntryRemoved.code,
    });
  });
});

describe("ApplyEventRosterResolver", () => {
  it("applies the roster for the current user", async () => {
    const summary = { idEvents: "event-1", filledSlots: 2 };
    const service = {
      execute: jest.fn().mockResolvedValue(summary),
    } as unknown as ApplyEventRosterService;

    const response = await new ApplyEventRosterResolver(
      service,
    ).applyEventRoster(user, { idEvents: "event-1" });

    expect(service.execute).toHaveBeenCalledWith("user-1", "event-1");
    expect(response).toMatchObject({
      code: RESPONSE_MESSAGES.events.rosterApplied.code,
      data: summary,
    });
  });
});

describe("SendEventRosterEmailResolver", () => {
  it("sends the list for the current user", async () => {
    const summary = { idEvents: "event-1", sentCount: 1 };
    const service = {
      execute: jest.fn().mockResolvedValue(summary),
    } as unknown as SendEventRosterEmailService;
    const input = { idEvents: "event-1", includeEmployees: true };

    const response = await new SendEventRosterEmailResolver(
      service,
    ).sendEventRosterEmail(user, input);

    expect(service.execute).toHaveBeenCalledWith("user-1", input);
    expect(response).toMatchObject({
      code: RESPONSE_MESSAGES.events.rosterEmailSent.code,
      data: summary,
    });
  });
});
