import { Field, ObjectType } from "@nestjs/graphql";
import { FilterOptionDto } from "./filter-option.dto";

/**
 * The records a list can actually be filtered by: only the ones referenced by
 * at least one record of that list. A kind the list has no filter for is empty.
 */
@ObjectType()
export class ListFilterOptionsResponseDto {
  @Field(() => [FilterOptionDto])
  leads!: FilterOptionDto[];

  @Field(() => [FilterOptionDto])
  customers!: FilterOptionDto[];

  @Field(() => [FilterOptionDto])
  budgets!: FilterOptionDto[];

  @Field(() => [FilterOptionDto])
  contracts!: FilterOptionDto[];

  @Field(() => [FilterOptionDto])
  events!: FilterOptionDto[];
}
