import { AppException } from "../../../../common/exceptions/app-exception";
import { APP_ERRORS } from "../../../../common/exceptions/app-errors.catalog";
import { BudgetItemsEntity } from "../../../budgets/entities/budget-items.entity";
import { BudgetItemType } from "../../../budgets/enums/budget-item-type.enum";
import { EmployeesEntity } from "../../../employees/entities/employees.entity";
import { EmployeeGender } from "../../../employees/enums/employee-gender.enum";
import { EventEntity } from "../../entities/event.entity";
import { EventStatus } from "../../enums/event-status.enum";

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** The gender a staffing line asks for, read from its service description. */
export function inferRequiredGenderFromServiceDescription(
  description?: string,
): EmployeeGender | undefined {
  const normalized = normalizeText(description || "");

  // Female terms
  if (
    normalized.includes("copeira") ||
    normalized.includes("garconete") ||
    normalized.includes("porteira") ||
    normalized.includes("monitora")
  ) {
    return EmployeeGender.FEMALE;
  }

  // Male terms
  if (
    normalized.includes("copeiro") ||
    normalized.includes("garcom") ||
    normalized.includes("garcon") ||
    normalized.includes("porteiro") ||
    normalized.includes("monitor")
  ) {
    return EmployeeGender.MALE;
  }

  return undefined;
}

const SERVICE_GENDER_TO_EMPLOYEE_GENDER: Record<string, EmployeeGender> = {
  feminine: EmployeeGender.FEMALE,
  masculine: EmployeeGender.MALE,
};

/**
 * The gender a staffing line asks for: the one stored on the line
 * (`serviceGender`) wins; old lines without it fall back to the description.
 */
export function resolveRequiredGender(
  budgetItem:
    | Pick<BudgetItemsEntity, "description" | "serviceGender">
    | null
    | undefined,
): EmployeeGender | undefined {
  const stored = budgetItem?.serviceGender?.trim().toLowerCase();
  if (stored && SERVICE_GENDER_TO_EMPLOYEE_GENDER[stored]) {
    return SERVICE_GENDER_TO_EMPLOYEE_GENDER[stored];
  }

  return inferRequiredGenderFromServiceDescription(budgetItem?.description);
}

/**
 * Rules shared by the paid allocation slots and the pre-event roster: the
 * employee exists, is active and matches the gender the line asks for.
 */
export function assertEmployeeCanStaffItem(
  employee: EmployeesEntity | null | undefined,
  budgetItem:
    | Pick<BudgetItemsEntity, "description" | "serviceGender">
    | null
    | undefined,
): asserts employee is EmployeesEntity {
  if (!employee) {
    throw AppException.from(APP_ERRORS.events.employeeNotFound, undefined);
  }

  if (!employee.isActive) {
    throw AppException.from(APP_ERRORS.events.employeeInactive, undefined);
  }

  const requiredGender = resolveRequiredGender(budgetItem);

  if (requiredGender && employee.gender !== requiredGender) {
    throw AppException.from(
      APP_ERRORS.events.employeeGenderMismatch,
      undefined,
    );
  }
}

/** The roster can change only while the event has not ended or been called off. */
export function assertEventAcceptsStaffing(
  event: EventEntity | null,
): asserts event is EventEntity {
  if (!event) {
    throw AppException.from(APP_ERRORS.events.notFound, undefined);
  }

  if (
    event.status === EventStatus.CANCELED ||
    event.status === EventStatus.COMPLETED
  ) {
    throw AppException.from(APP_ERRORS.events.rosterLocked, undefined);
  }
}

/**
 * Paid slots keep accepting changes after the event is completed (the payment
 * is entered afterwards), but not once it was canceled.
 */
export function assertEventAcceptsPaidAllocation(
  event: EventEntity | null | undefined,
): void {
  if (event?.status === EventStatus.CANCELED) {
    throw AppException.from(APP_ERRORS.events.assignmentLocked, undefined);
  }
}

/** The line belongs to the event's budget and puts people on the event. */
export function assertItemIsStaffingLineOfEvent(
  budgetItem: BudgetItemsEntity | null,
  event: EventEntity,
): asserts budgetItem is BudgetItemsEntity {
  if (!budgetItem || budgetItem.idBudgets !== event.idBudgets) {
    throw AppException.from(APP_ERRORS.events.rosterItemNotFound, undefined);
  }

  if (
    budgetItem.itemType === BudgetItemType.SUPPLY ||
    budgetItem.position?.allocatesStaff !== true
  ) {
    throw AppException.from(APP_ERRORS.events.rosterItemNotStaffed, undefined);
  }
}
