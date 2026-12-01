import { InputType, Field } from "@nestjs/graphql";
import { IsOptional, IsDateString } from "class-validator";
import { IsUUID } from "../../../../common/validation/is-uuid.decorator";
import { PaginationInputDto } from "../../../../common/responses/dtos/pagination-input.dto";

@InputType()
export class GetEmployeesInputDto extends PaginationInputDto {
  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  idEmployees?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsDateString()
  endDate?: string;
}
