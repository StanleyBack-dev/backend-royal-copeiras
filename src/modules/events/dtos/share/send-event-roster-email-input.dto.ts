import { Field, InputType } from "@nestjs/graphql";
import { ArrayMaxSize, IsBoolean, IsEmail, IsOptional } from "class-validator";
import { IsUUID } from "../../../../common/validation/is-uuid.decorator";

@InputType()
export class SendEventRosterEmailInputDto {
  @Field()
  @IsUUID()
  idEvents!: string;

  /** Send a copy to every listed employee (declined ones left out). */
  @Field({ defaultValue: true })
  @IsBoolean()
  includeEmployees!: boolean;

  @Field(() => [String], { nullable: true })
  @IsOptional()
  @ArrayMaxSize(10)
  @IsEmail({}, { each: true })
  extraEmails?: string[];
}
