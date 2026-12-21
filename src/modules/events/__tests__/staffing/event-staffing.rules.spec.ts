import { eventsErrors } from "../../../../common/exceptions/catalogs/events-errors.catalog";
import { BudgetItemsEntity } from "../../../budgets/entities/budget-items.entity";
import { BudgetItemType } from "../../../budgets/enums/budget-item-type.enum";
import { EmployeesEntity } from "../../../employees/entities/employees.entity";
import { EmployeeGender } from "../../../employees/enums/employee-gender.enum";
import { EventEntity } from "../../entities/event.entity";
import { EventStatus } from "../../enums/event-status.enum";
import {
  assertEmployeeCanStaffItem,
  assertEventAcceptsStaffing,
  assertItemIsStaffingLineOfEvent,
  assertEventAcceptsPaidAllocation,
  inferRequiredGenderFromServiceDescription,
  resolveRequiredGender,
} from "../../validators/staffing/event-staffing.rules";

const event = { idEvents: "event-1", idBudgets: "budget-1" } as EventEntity;

function staffingItem(
  overrides: Partial<BudgetItemsEntity> = {},
): BudgetItemsEntity {
  return {
    idBudgetItems: "item-1",
    idBudgets: "budget-1",
    itemType: BudgetItemType.LABOR,
    description: "Copeira",
    position: { allocatesStaff: true },
    ...overrides,
  } as BudgetItemsEntity;
}

describe("event staffing rules", () => {
  it("infers the gender of the line from its description", () => {
    expect(inferRequiredGenderFromServiceDescription("Garçonete")).toBe(
      EmployeeGender.FEMALE,
    );
    expect(inferRequiredGenderFromServiceDescription("Garçom")).toBe(
      EmployeeGender.MALE,
    );
    expect(inferRequiredGenderFromServiceDescription("Recepção")).toBe(
      undefined,
    );
  });

  it("rejects missing, inactive or mismatched employees", () => {
    const item = staffingItem();
    expect(() => assertEmployeeCanStaffItem(null, item)).toThrow(
      eventsErrors.employeeNotFound.message,
    );
    expect(() =>
      assertEmployeeCanStaffItem({ isActive: false } as EmployeesEntity, item),
    ).toThrow(eventsErrors.employeeInactive.message);
    expect(() =>
      assertEmployeeCanStaffItem(
        { isActive: true, gender: EmployeeGender.MALE } as EmployeesEntity,
        item,
      ),
    ).toThrow(eventsErrors.employeeGenderMismatch.message);
    expect(() =>
      assertEmployeeCanStaffItem(
        { isActive: true, gender: EmployeeGender.FEMALE } as EmployeesEntity,
        item,
      ),
    ).not.toThrow();
  });

  it("locks the roster of completed and canceled events", () => {
    expect(() => assertEventAcceptsStaffing(null)).toThrow(
      eventsErrors.notFound.message,
    );
    for (const status of [EventStatus.COMPLETED, EventStatus.CANCELED]) {
      expect(() =>
        assertEventAcceptsStaffing({ ...event, status } as EventEntity),
      ).toThrow(eventsErrors.rosterLocked.message);
    }
    expect(() =>
      assertEventAcceptsStaffing({
        ...event,
        status: EventStatus.SCHEDULED,
      } as EventEntity),
    ).not.toThrow();
  });

  it("accepts only staffing lines of the event's own budget", () => {
    expect(() => assertItemIsStaffingLineOfEvent(null, event)).toThrow(
      eventsErrors.rosterItemNotFound.message,
    );
    expect(() =>
      assertItemIsStaffingLineOfEvent(
        staffingItem({ idBudgets: "other-budget" }),
        event,
      ),
    ).toThrow(eventsErrors.rosterItemNotFound.message);
    expect(() =>
      assertItemIsStaffingLineOfEvent(
        staffingItem({ itemType: BudgetItemType.SUPPLY }),
        event,
      ),
    ).toThrow(eventsErrors.rosterItemNotStaffed.message);
    expect(() =>
      assertItemIsStaffingLineOfEvent(
        staffingItem({ position: { allocatesStaff: false } as never }),
        event,
      ),
    ).toThrow(eventsErrors.rosterItemNotStaffed.message);
    expect(() =>
      assertItemIsStaffingLineOfEvent(staffingItem(), event),
    ).not.toThrow();
  });

  it("prefers the gender stored on the line over its description", () => {
    expect(
      resolveRequiredGender({
        description: "Auxiliar",
        serviceGender: "masculine",
      }),
    ).toBe(EmployeeGender.MALE);
    expect(
      resolveRequiredGender({
        description: "Garçom/Garçonete",
        serviceGender: "masculine",
      }),
    ).toBe(EmployeeGender.MALE);
    expect(
      resolveRequiredGender({ description: "Copeira", serviceGender: null }),
    ).toBe(EmployeeGender.FEMALE);
    expect(
      resolveRequiredGender({ description: "Auxiliar", serviceGender: null }),
    ).toBeUndefined();
  });

  it("keeps paid slots editable after the event, but not when canceled", () => {
    expect(() =>
      assertEventAcceptsPaidAllocation({
        status: EventStatus.COMPLETED,
      } as EventEntity),
    ).not.toThrow();
    expect(() =>
      assertEventAcceptsPaidAllocation({
        status: EventStatus.CANCELED,
      } as EventEntity),
    ).toThrow(eventsErrors.assignmentLocked.message);
  });
});
