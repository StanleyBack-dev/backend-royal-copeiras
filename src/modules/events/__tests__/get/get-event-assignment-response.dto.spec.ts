import { BudgetItemsEntity } from "../../../budgets/entities/budget-items.entity";
import { EmployeeGender } from "../../../employees/enums/employee-gender.enum";
import { GetEventAssignmentResponseDto } from "../../dtos/get/get-event-assignment-response.dto";
import { EventAssignmentEntity } from "../../entities/event-assignment.entity";

function buildAssignment(budgetItem: Partial<BudgetItemsEntity>) {
  return {
    idEventAssignments: "assignment-1",
    idBudgetItems: "item-1",
    allocationIndex: 1,
    employeePayment: 0,
    overtimeHourlyPayment: 30,
    isActive: true,
    budgetItem: budgetItem as BudgetItemsEntity,
    createdAt: new Date("2026-12-21T10:00:00Z"),
    updatedAt: new Date("2026-12-21T10:00:00Z"),
  } as EventAssignmentEntity;
}

describe("GetEventAssignmentResponseDto.fromEntity", () => {
  it("exposes the gender stored on the line before the description", () => {
    const dto = GetEventAssignmentResponseDto.fromEntity(
      buildAssignment({ description: "Auxiliar", serviceGender: "masculine" }),
    );

    expect(dto.requiredGender).toBe(EmployeeGender.MALE);
  });

  it("falls back to the description, or null for a neutral line", () => {
    expect(
      GetEventAssignmentResponseDto.fromEntity(
        buildAssignment({ description: "Copeira", serviceGender: null }),
      ).requiredGender,
    ).toBe(EmployeeGender.FEMALE);
    expect(
      GetEventAssignmentResponseDto.fromEntity(
        buildAssignment({ description: "Recepção", serviceGender: null }),
      ).requiredGender,
    ).toBeNull();
  });
});
