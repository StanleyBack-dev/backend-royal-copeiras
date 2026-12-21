import { Field, Float, Int, ObjectType } from "@nestjs/graphql";
import { EventAssignmentEntity } from "../../entities/event-assignment.entity";
import { EmployeeGender } from "../../../employees/enums/employee-gender.enum";
import { resolveRequiredGender } from "../../validators/staffing/event-staffing.rules";
import { formatLocalDateTime } from "../../../../common/responses/format-local-datetime.util";

@ObjectType()
export class GetEventAssignmentResponseDto {
  static fromEntity(
    entity: EventAssignmentEntity,
  ): GetEventAssignmentResponseDto {
    const dto = new GetEventAssignmentResponseDto();
    dto.idEventAssignments = entity.idEventAssignments;
    dto.idBudgetItems = entity.idBudgetItems;
    dto.idEmployees = entity.idEmployees;
    dto.allocationIndex = entity.allocationIndex;
    dto.employeePayment = entity.employeePayment;
    dto.overtimeHourlyPayment = entity.overtimeHourlyPayment;
    dto.isActive = entity.isActive;
    dto.budgetItemDescription = entity.budgetItem?.description;
    dto.budgetItemQuantity = entity.budgetItem?.quantity;
    dto.eventDateIndex = entity.budgetItem?.eventDateIndex ?? 0;
    dto.requiredGender = resolveRequiredGender(entity.budgetItem) ?? null;
    dto.employeeName = entity.employee?.name;
    dto.createdAt =
      formatLocalDateTime(entity.createdAt) || String(entity.createdAt);
    dto.updatedAt =
      formatLocalDateTime(entity.updatedAt) || String(entity.updatedAt);
    return dto;
  }

  @Field()
  idEventAssignments!: string;

  /**
   * The employee gender the slot's line asks for, resolved by the same rule
   * the backend enforces, so the UI never offers someone it would reject.
   */
  @Field(() => EmployeeGender, { nullable: true })
  requiredGender?: EmployeeGender | null;

  @Field()
  idBudgetItems!: string;

  @Field({ nullable: true })
  idEmployees?: string;

  @Field()
  allocationIndex!: number;

  @Field(() => Float)
  employeePayment!: number;

  @Field(() => Float)
  overtimeHourlyPayment!: number;

  @Field()
  isActive!: boolean;

  @Field({ nullable: true })
  budgetItemDescription?: string;

  @Field({ nullable: true })
  budgetItemQuantity?: number;

  @Field(() => Int)
  eventDateIndex!: number;

  @Field({ nullable: true })
  employeeName?: string;

  @Field()
  createdAt!: string;

  @Field()
  updatedAt!: string;
}
