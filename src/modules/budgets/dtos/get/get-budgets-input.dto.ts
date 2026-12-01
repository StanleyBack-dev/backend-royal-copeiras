import { Field, InputType } from "@nestjs/graphql";
import { IsArray, IsDateString, IsEnum, IsOptional } from "class-validator";
import { IsUUID } from "../../../../common/validation/is-uuid.decorator";
import { PaginationInputDto } from "../../../../common/responses/dtos/pagination-input.dto";
import { BudgetStatus } from "../../enums/budget-status.enum";

@InputType()
export class GetBudgetsInputDto extends PaginationInputDto {
  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  idBudgets?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  idLeads?: string;

  /** The budget of this contract. */
  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  idContracts?: string;

  @Field(() => BudgetStatus, { nullable: true })
  @IsOptional()
  @IsEnum(BudgetStatus)
  status?: BudgetStatus;

  /** Any of these (the lists show several statuses under one name). */
  @Field(() => [BudgetStatus], { nullable: true })
  @IsOptional()
  @IsArray()
  @IsEnum(BudgetStatus, { each: true })
  statuses?: BudgetStatus[];

  @Field({ nullable: true })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsDateString()
  endDate?: string;
}
