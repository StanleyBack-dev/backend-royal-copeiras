import { Field, InputType } from "@nestjs/graphql";
import { IsArray, IsBoolean, IsEnum, IsOptional } from "class-validator";
import { IsUUID } from "../../../../common/validation/is-uuid.decorator";
import { PageAccessKey } from "../../../auth/enums/page-access-key.enum";

@InputType()
export class SetUserPagePermissionsInputDto {
  @Field()
  @IsUUID()
  idUsers!: string;

  @Field(() => Boolean)
  @IsBoolean()
  useGroupDefaults!: boolean;

  @Field(() => [PageAccessKey], { nullable: true })
  @IsOptional()
  @IsArray()
  @IsEnum(PageAccessKey, { each: true })
  pagePermissions?: PageAccessKey[];
}
