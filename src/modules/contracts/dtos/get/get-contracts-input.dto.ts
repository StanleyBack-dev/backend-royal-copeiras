import { Field, InputType } from "@nestjs/graphql";
import { IsArray, IsDateString, IsEnum, IsOptional } from "class-validator";
import { IsUUID } from "../../../../common/validation/is-uuid.decorator";
import { PaginationInputDto } from "../../../../common/responses/dtos/pagination-input.dto";
import { ContractStatus } from "../../enums/contract-status.enum";

@InputType()
export class GetContractsInputDto extends PaginationInputDto {
  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  idContracts?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  idBudgets?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  idLeads?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  idCustomers?: string;

  @Field(() => ContractStatus, { nullable: true })
  @IsOptional()
  @IsEnum(ContractStatus)
  status?: ContractStatus;

  /** Any of these (the lists show several statuses under one name). */
  @Field(() => [ContractStatus], { nullable: true })
  @IsOptional()
  @IsArray()
  @IsEnum(ContractStatus, { each: true })
  statuses?: ContractStatus[];

  @Field({ nullable: true })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsDateString()
  endDate?: string;
}
