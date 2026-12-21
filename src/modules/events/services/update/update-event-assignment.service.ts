import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { AuthorizationService } from "../../../auth/services/authorization.service";
import { AuthPermission } from "../../../auth/enums/auth-permission.enum";
import { AppException } from "../../../../common/exceptions/app-exception";
import { APP_ERRORS } from "../../../../common/exceptions/app-errors.catalog";
import { EventAssignmentEntity } from "../../entities/event-assignment.entity";
import { EmployeesEntity } from "../../../employees/entities/employees.entity";
import { UpdateEventAssignmentInputDto } from "../../dtos/update/update-event-assignment-input.dto";
import { UpdateEventAssignmentResponseDto } from "../../dtos/update/update-event-assignment-response.dto";
import {
  assertEmployeeCanStaffItem,
  assertEventAcceptsPaidAllocation,
} from "../../validators/staffing/event-staffing.rules";

@Injectable()
export class UpdateEventAssignmentService {
  constructor(
    @InjectRepository(EventAssignmentEntity)
    private readonly eventAssignmentsRepository: Repository<EventAssignmentEntity>,
    @InjectRepository(EmployeesEntity)
    private readonly employeesRepository: Repository<EmployeesEntity>,
    private readonly authorizationService: AuthorizationService,
  ) {}

  async execute(
    userId: string,
    input: UpdateEventAssignmentInputDto,
  ): Promise<UpdateEventAssignmentResponseDto> {
    await this.authorizationService.assertPermissionForUserId(
      userId,
      AuthPermission.MANAGE_BUDGETS,
    );

    const record = await this.eventAssignmentsRepository.findOne({
      where: { idEventAssignments: input.idEventAssignments },
      relations: { event: true, budgetItem: true },
    });

    if (!record) {
      throw AppException.from(APP_ERRORS.events.assignmentNotFound, undefined);
    }

    assertEventAcceptsPaidAllocation(record.event);

    if (!input.idEmployees?.trim()) {
      throw AppException.from(APP_ERRORS.events.employeeRequired, undefined);
    }

    if (
      input.employeePayment === undefined ||
      input.employeePayment === null ||
      Number.isNaN(Number(input.employeePayment))
    ) {
      throw AppException.from(
        APP_ERRORS.events.employeePaymentRequired,
        undefined,
      );
    }

    const employee = await this.employeesRepository.findOne({
      where: { idEmployees: input.idEmployees },
    });

    assertEmployeeCanStaffItem(employee, record.budgetItem);

    await this.assertEmployeeNotAssignedOnSameDay(record, employee.idEmployees);

    record.idEmployees = employee.idEmployees;
    record.employeePayment = Number(input.employeePayment.toFixed(2));

    if (
      input.overtimeHourlyPayment !== undefined &&
      input.overtimeHourlyPayment !== null
    ) {
      record.overtimeHourlyPayment = Number(
        input.overtimeHourlyPayment.toFixed(2),
      );
    }

    if (input.isActive !== undefined) {
      record.isActive = input.isActive;
    }

    const saved = await this.eventAssignmentsRepository.save(record);

    const complete = await this.eventAssignmentsRepository.findOne({
      where: { idEventAssignments: saved.idEventAssignments },
      relations: { employee: true, budgetItem: true },
    });

    return UpdateEventAssignmentResponseDto.fromEntity(complete || saved);
  }

  /**
   * The same employee may work several days of one event, but can hold only
   * one active allocation per event day.
   */
  private async assertEmployeeNotAssignedOnSameDay(
    record: EventAssignmentEntity,
    idEmployees: string,
  ): Promise<void> {
    const eventDateIndex = record.budgetItem?.eventDateIndex ?? 0;

    const employeeAssignments = await this.eventAssignmentsRepository.find({
      where: { idEvents: record.idEvents, idEmployees, isActive: true },
      relations: { budgetItem: true },
    });

    const hasConflict = employeeAssignments.some(
      (assignment) =>
        assignment.idEventAssignments !== record.idEventAssignments &&
        (assignment.budgetItem?.eventDateIndex ?? 0) === eventDateIndex,
    );

    if (hasConflict) {
      throw AppException.from(
        APP_ERRORS.events.employeeAlreadyAssignedOnDay,
        undefined,
      );
    }
  }
}
