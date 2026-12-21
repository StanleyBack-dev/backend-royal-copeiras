import type { EventEntity } from "../../entities/event.entity";
import type { EventRosterEntryEntity } from "../../entities/event-roster-entry.entity";
import { EventRosterStatus } from "../../enums/event-roster-status.enum";
import {
  buildEventRosterShareContent,
  describePersonRoles,
  formatShareDay,
} from "../../utils/build-event-roster-share-content.util";

const event = {
  idEvents: "event-1",
  eventNumber: "EVT-2026-00034",
  customer: { name: "Benuá" },
  budget: {
    eventDates: ["2027-09-05", "2027-09-06"],
    eventArrivalTimes: ["16:00", "18:00"],
    eventDepartureTimes: ["23:00", "22:00"],
    eventLocation: ["Espaço Nobre", ""],
  },
} as unknown as EventEntity;

function entry(
  overrides: Partial<EventRosterEntryEntity>,
): EventRosterEntryEntity {
  return {
    idBudgetItems: "copeira-d0",
    idEmployees: "bia",
    eventDateIndex: 0,
    status: EventRosterStatus.CONFIRMED,
    isReserve: false,
    employee: { name: "Bia" },
    budgetItem: { description: "Copeira", sortOrder: 1, position: null },
    ...overrides,
  } as unknown as EventRosterEntryEntity;
}

describe("buildEventRosterShareContent", () => {
  it("groups people per day and position, holders before reserves", () => {
    const content = buildEventRosterShareContent(event, [
      entry({
        idEmployees: "carla",
        isReserve: true,
        employee: { name: "Carla" } as never,
      }),
      entry({}),
      entry({
        idBudgetItems: "garcom-d1",
        idEmployees: "joao",
        eventDateIndex: 1,
        status: EventRosterStatus.INVITED,
        employee: { name: "João" } as never,
        budgetItem: {
          description: "x",
          sortOrder: 1,
          position: { name: "Garçom" },
        } as never,
      }),
    ]);

    expect(content.eventNumber).toBe("EVT-2026-00034");
    expect(content.customerName).toBe("Benuá");
    expect(content.days).toHaveLength(2);
    expect(content.days[0]).toMatchObject({
      label: "Domingo, 05/09/2027",
      time: "16:00 às 23:00",
      location: "Espaço Nobre",
    });
    expect(content.days[0].positions[0].people.map((p) => p.name)).toEqual([
      "Bia",
      "Carla",
    ]);
    expect(content.days[1].location).toBeUndefined();
    expect(content.days[1].positions[0]).toMatchObject({
      label: "Garçom",
      people: [{ name: "João", confirmed: false }],
    });
  });

  it("leaves declined people and empty days out", () => {
    const content = buildEventRosterShareContent(event, [
      entry({ status: EventRosterStatus.DECLINED }),
    ]);
    expect(content.days).toEqual([]);
  });

  it("tells where a person is listed", () => {
    const content = buildEventRosterShareContent(event, [
      entry({ isReserve: true }),
    ]);
    expect(describePersonRoles(content, "bia")).toEqual([
      "Copeira (reserva) — Domingo, 05/09/2027",
    ]);
  });

  it("names a day without a date by its number", () => {
    expect(formatShareDay(undefined, 1)).toBe("Dia 2");
  });
});
