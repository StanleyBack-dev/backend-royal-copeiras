import { Field, ObjectType } from "@nestjs/graphql";

@ObjectType()
export class FilterOptionDto {
  @Field()
  value!: string;

  @Field()
  label!: string;

  @Field({ nullable: true })
  description?: string;
}
