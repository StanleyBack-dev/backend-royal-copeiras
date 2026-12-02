import { Field, InputType } from "@nestjs/graphql";
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsOptional,
  Matches,
} from "class-validator";
import { IsUUID } from "../../../../common/validation/is-uuid.decorator";
import { PaginationInputDto } from "../../../../common/responses/dtos/pagination-input.dto";
import { EventStatus } from "../../enums/event-status.enum";

@InputType()
export class GetEventsInputDto extends PaginationInputDto {
  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  idEvents?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  idContracts?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  idCustomers?: string;

  @Field(() => EventStatus, { nullable: true })
  @IsOptional()
  @IsEnum(EventStatus)
  status?: EventStatus;

  /** Only events with a day from today on, the nearest first. */
  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  upcoming?: boolean;

  /** Only events with a day (YYYY-MM-DD) from this one on. */
  @Field({ nullable: true })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  eventDateFrom?: string;

  /** Only events with a day (YYYY-MM-DD) up to this one. */
  @Field({ nullable: true })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  eventDateTo?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsDateString()
  endDate?: string;
}
