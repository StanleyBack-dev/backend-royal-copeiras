import { InputType, Field } from "@nestjs/graphql";
import { IsOptional, IsEmail } from "class-validator";
import { IsUUID } from "../../../../common/validation/is-uuid.decorator";

@InputType()
export class GetUserInputDto {
  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  idUsers?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsEmail()
  email?: string;
}
