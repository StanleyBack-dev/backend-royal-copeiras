import { Field, InputType } from "@nestjs/graphql";
import { IsBoolean, IsOptional, IsString, MaxLength } from "class-validator";
import { IsUUID } from "../../../../common/validation/is-uuid.decorator";

@InputType()
export class AddEventRosterEntryInputDto {
  @Field()
  @IsUUID()
  idEvents!: string;

  @Field()
  @IsUUID()
  idBudgetItems!: string;

  @Field()
  @IsUUID()
  idEmployees!: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  isReserve?: boolean;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
