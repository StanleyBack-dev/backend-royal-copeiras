import { Field, Int, ObjectType } from "@nestjs/graphql";
import { EventRosterEntryEntity } from "../../entities/event-roster-entry.entity";
import { EventRosterStatus } from "../../enums/event-roster-status.enum";
import { formatLocalDateTime } from "../../../../common/responses/format-local-datetime.util";

@ObjectType()
export class EventRosterEntryResponseDto {
  /**
   * `includeContact` is set only for users who may read employees: phone and
   * e-mail are personal data guarded by READ_EMPLOYEES.
   */
  static fromEntity(
    entity: EventRosterEntryEntity,
    includeContact = false,
  ): EventRosterEntryResponseDto {
    const dto = new EventRosterEntryResponseDto();
    dto.idEventRosterEntries = entity.idEventRosterEntries;
    dto.idEvents = entity.idEvents;
    dto.idBudgetItems = entity.idBudgetItems;
    dto.idEmployees = entity.idEmployees;
    dto.eventDateIndex = entity.eventDateIndex;
    dto.status = entity.status;
    dto.isReserve = entity.isReserve;
    dto.notes = entity.notes ?? null;
    dto.employeeName = entity.employee?.name;
    dto.employeePhone = includeContact
      ? (entity.employee?.phone ?? null)
      : null;
    dto.employeeEmail = includeContact
      ? (entity.employee?.email ?? null)
      : null;
    dto.positionName = entity.budgetItem?.position?.name ?? null;
    dto.budgetItemDescription = entity.budgetItem?.description;
    dto.createdAt =
      formatLocalDateTime(entity.createdAt) || String(entity.createdAt);
    dto.updatedAt =
      formatLocalDateTime(entity.updatedAt) || String(entity.updatedAt);
    return dto;
  }

  @Field()
  idEventRosterEntries!: string;

  @Field()
  idEvents!: string;

  @Field()
  idBudgetItems!: string;

  @Field()
  idEmployees!: string;

  @Field(() => Int)
  eventDateIndex!: number;

  @Field(() => EventRosterStatus)
  status!: EventRosterStatus;

  @Field()
  isReserve!: boolean;

  @Field(() => String, { nullable: true })
  notes?: string | null;

  @Field({ nullable: true })
  employeeName?: string;

  @Field(() => String, { nullable: true })
  employeePhone?: string | null;

  @Field(() => String, { nullable: true })
  employeeEmail?: string | null;

  @Field(() => String, { nullable: true })
  positionName?: string | null;

  @Field({ nullable: true })
  budgetItemDescription?: string;

  @Field()
  createdAt!: string;

  @Field()
  updatedAt!: string;
}
