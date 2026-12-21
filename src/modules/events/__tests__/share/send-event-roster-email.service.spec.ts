import { ConfigService } from "@nestjs/config";
import { Repository } from "typeorm";
import { eventsErrors } from "../../../../common/exceptions/catalogs/events-errors.catalog";
import { AuthorizationService } from "../../../auth/services/authorization.service";
import type { IMailProvider } from "../../../mails/contracts/mail-provider.contract";
import { EventEntity } from "../../entities/event.entity";
import { EventRosterEntryEntity } from "../../entities/event-roster-entry.entity";
import { EventRosterStatus } from "../../enums/event-roster-status.enum";
import { EventStatus } from "../../enums/event-status.enum";
import { SendEventRosterEmailService } from "../../services/share/send-event-roster-email.service";

describe("SendEventRosterEmailService", () => {
  let eventsRepo: { findOne: jest.Mock };
  let rosterRepo: { find: jest.Mock };
  let mailProvider: { send: jest.Mock };
  let authorizationService: jest.Mocked<AuthorizationService>;
  let service: SendEventRosterEmailService;

  const entries = [
    {
      idBudgetItems: "item-1",
      idEmployees: "bia",
      eventDateIndex: 0,
      status: EventRosterStatus.CONFIRMED,
      isReserve: false,
      employee: { name: "Bia", email: "bia@example.com" },
      budgetItem: { description: "Copeira", sortOrder: 1 },
    },
    {
      idBudgetItems: "item-1",
      idEmployees: "val",
      eventDateIndex: 0,
      status: EventRosterStatus.INVITED,
      isReserve: false,
      employee: { name: "Val", email: null },
      budgetItem: { description: "Copeira", sortOrder: 1 },
    },
  ];

  beforeEach(() => {
    eventsRepo = {
      findOne: jest.fn().mockResolvedValue({
        idEvents: "event-1",
        eventNumber: "EVT-1",
        status: EventStatus.SCHEDULED,
        budget: { eventDates: ["2027-09-05"] },
      }),
    };
    rosterRepo = { find: jest.fn().mockResolvedValue(entries) };
    mailProvider = { send: jest.fn().mockResolvedValue(undefined) };
    authorizationService = {
      assertPermissionForUserId: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<AuthorizationService>;

    service = new SendEventRosterEmailService(
      eventsRepo as unknown as Repository<EventEntity>,
      rosterRepo as unknown as Repository<EventRosterEntryEntity>,
      authorizationService,
      mailProvider as unknown as IMailProvider,
      { get: jest.fn() } as unknown as ConfigService,
    );
  });

  it("sends one copy per employee e-mail and extra, without duplicates", async () => {
    const result = await service.execute("user-1", {
      idEvents: "event-1",
      includeEmployees: true,
      extraEmails: ["chefe@example.com", "BIA@example.com"],
    });

    expect(mailProvider.send).toHaveBeenCalledTimes(2);
    expect(mailProvider.send.mock.calls[0][0]).toMatchObject({
      to: { email: "bia@example.com", name: "Bia" },
    });
    expect(mailProvider.send.mock.calls[0][0].html).toContain("Olá, Bia!");
    expect(mailProvider.send.mock.calls[1][0].to).toEqual({
      email: "chefe@example.com",
    });
    expect(result).toEqual({
      idEvents: "event-1",
      sentCount: 2,
      employeesWithoutEmail: ["Val"],
      failedEmails: [],
    });
  });

  it("can send only to the extra addresses", async () => {
    await service.execute("user-1", {
      idEvents: "event-1",
      includeEmployees: false,
      extraEmails: ["chefe@example.com"],
    });

    expect(mailProvider.send).toHaveBeenCalledTimes(1);
  });

  it("reports addresses the provider refused", async () => {
    mailProvider.send
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("bounce"));

    const result = await service.execute("user-1", {
      idEvents: "event-1",
      includeEmployees: true,
      extraEmails: ["chefe@example.com"],
    });

    expect(result.sentCount).toBe(1);
    expect(result.failedEmails).toEqual(["chefe@example.com"]);
  });

  it("fails when no e-mail could be sent", async () => {
    mailProvider.send.mockRejectedValue(new Error("down"));

    await expect(
      service.execute("user-1", {
        idEvents: "event-1",
        includeEmployees: true,
      }),
    ).rejects.toThrow(eventsErrors.rosterShareSendFailed.message);
  });

  it("refuses when there is nobody to send to", async () => {
    await expect(
      service.execute("user-1", {
        idEvents: "event-1",
        includeEmployees: false,
      }),
    ).rejects.toThrow(eventsErrors.rosterShareNoRecipients.message);
  });

  it("refuses an empty list", async () => {
    rosterRepo.find.mockResolvedValue([]);

    await expect(
      service.execute("user-1", {
        idEvents: "event-1",
        includeEmployees: true,
      }),
    ).rejects.toThrow(eventsErrors.rosterShareEmpty.message);
  });

  it("refuses a canceled or missing event", async () => {
    eventsRepo.findOne.mockResolvedValueOnce({
      idEvents: "event-1",
      status: EventStatus.CANCELED,
    });
    await expect(
      service.execute("user-1", {
        idEvents: "event-1",
        includeEmployees: true,
      }),
    ).rejects.toThrow(eventsErrors.rosterShareCanceled.message);

    eventsRepo.findOne.mockResolvedValueOnce(null);
    await expect(
      service.execute("user-1", {
        idEvents: "event-1",
        includeEmployees: true,
      }),
    ).rejects.toThrow(eventsErrors.notFound.message);
  });
});
