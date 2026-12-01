import { Field, InputType } from "@nestjs/graphql";
import { IsOptional } from "class-validator";
import { IsUUID } from "../../../../common/validation/is-uuid.decorator";
import { PaginationInputDto } from "../../../../common/responses/dtos/pagination-input.dto";

@InputType()
export class GetUsersInputDto extends PaginationInputDto {
  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  idUsers?: string;
}
