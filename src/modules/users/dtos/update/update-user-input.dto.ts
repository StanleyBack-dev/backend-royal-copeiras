import { InputType, Field } from "@nestjs/graphql";
import { IsOptional, IsString, IsBoolean, IsUrl } from "class-validator";
import { IsUUID } from "../../../../common/validation/is-uuid.decorator";

@InputType()
export class UpdateUserInputDto {
  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  idUsers?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  name?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUrl({}, { message: "A URL do avatar deve ser válida." })
  urlAvatar?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  status?: boolean;
}
