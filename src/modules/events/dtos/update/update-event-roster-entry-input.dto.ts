import { Field, InputType } from "@nestjs/graphql";
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
} from "class-validator";
import { IsUUID } from "../../../../common/validation/is-uuid.decorator";
import { EventRosterStatus } from "../../enums/event-roster-status.enum";

@InputType()
export class UpdateEventRosterEntryInputDto {
  @Field()
  @IsUUID()
  idEventRosterEntries!: string;

  /** Moves the person to another position of the same event day. */
  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  idBudgetItems?: string;

  @Field(() => EventRosterStatus, { nullable: true })
  @IsOptional()
  @IsEnum(EventRosterStatus)
  status?: EventRosterStatus;

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  isReserve?: boolean;

  /** Empty string clears the note. */
  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
