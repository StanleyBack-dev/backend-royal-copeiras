import type { EventEntity } from "../entities/event.entity";
import type { EventRosterEntryEntity } from "../entities/event-roster-entry.entity";
import { EventRosterStatus } from "../enums/event-roster-status.enum";

export interface EventRosterSharePerson {
  idEmployees: string;
  name: string;
  isReserve: boolean;
  confirmed: boolean;
}

export interface EventRosterSharePosition {
  label: string;
  people: EventRosterSharePerson[];
}

export interface EventRosterShareDay {
  label: string;
  time?: string;
  location?: string;
  positions: EventRosterSharePosition[];
}

/** What the e-mail tells about the event and who works in it. */
export interface EventRosterShareContent {
  eventNumber: string;
  customerName?: string;
  days: EventRosterShareDay[];
}

const WEEKDAYS = [
  "Domingo",
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
];

export function formatShareDay(iso: string | undefined, index: number): string {
  if (!iso) return `Dia ${index + 1}`;
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return `Dia ${index + 1}`;
  const weekday =
    WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${weekday}, ${pad(day)}/${pad(month)}/${year}`;
}

/**
 * The event days with their positions and the people listed for each one.
 * Declined people are left out; reserves come after the holders.
 */
export function buildEventRosterShareContent(
  event: EventEntity,
  entries: EventRosterEntryEntity[],
): EventRosterShareContent {
  const budget = event.budget;
  const dates = budget?.eventDates ?? [];
  const active = entries.filter(
    (entry) => entry.status !== EventRosterStatus.DECLINED,
  );
  const dayIndexes = new Set<number>(
    active.map((entry) => entry.eventDateIndex),
  );
  dates.forEach((_, index) => dayIndexes.add(index));

  const days = [...dayIndexes]
    .sort((left, right) => left - right)
    .map((dayIndex): EventRosterShareDay => {
      const arrival = budget?.eventArrivalTimes?.[dayIndex];
      const departure = budget?.eventDepartureTimes?.[dayIndex];
      const positions = new Map<string, EventRosterSharePosition>();
      const sortOrder = new Map<string, number>();

      for (const entry of active.filter(
        (item) => item.eventDateIndex === dayIndex,
      )) {
        const label =
          entry.budgetItem?.position?.name ||
          entry.budgetItem?.description ||
          "Equipe";
        const position = positions.get(entry.idBudgetItems) ?? {
          label,
          people: [],
        };
        position.people.push({
          idEmployees: entry.idEmployees,
          name: entry.employee?.name ?? "Colaborador",
          isReserve: entry.isReserve,
          confirmed: entry.status === EventRosterStatus.CONFIRMED,
        });
        positions.set(entry.idBudgetItems, position);
        sortOrder.set(entry.idBudgetItems, entry.budgetItem?.sortOrder ?? 0);
      }

      return {
        label: formatShareDay(dates[dayIndex], dayIndex),
        time:
          arrival && departure
            ? `${arrival} às ${departure}`
            : arrival || undefined,
        location: budget?.eventLocation?.[dayIndex] || undefined,
        positions: [...positions.entries()]
          .sort(
            ([left], [right]) =>
              (sortOrder.get(left) ?? 0) - (sortOrder.get(right) ?? 0),
          )
          .map(([, position]) => ({
            ...position,
            people: [...position.people].sort(
              (left, right) => Number(left.isReserve) - Number(right.isReserve),
            ),
          })),
      };
    })
    .filter((day) => day.positions.length > 0);

  return {
    eventNumber: event.eventNumber ?? "",
    customerName: event.customer?.name ?? event.lead?.name ?? undefined,
    days,
  };
}

/** Where one person is listed, e.g. "Copeira — Domingo, 05/09/2027". */
export function describePersonRoles(
  content: EventRosterShareContent,
  idEmployees: string,
): string[] {
  return content.days.flatMap((day) =>
    day.positions
      .filter((position) =>
        position.people.some((person) => person.idEmployees === idEmployees),
      )
      .map((position) => {
        const person = position.people.find(
          (item) => item.idEmployees === idEmployees,
        );
        const reserve = person?.isReserve ? " (reserva)" : "";
        return `${position.label}${reserve} — ${day.label}`;
      }),
  );
}
