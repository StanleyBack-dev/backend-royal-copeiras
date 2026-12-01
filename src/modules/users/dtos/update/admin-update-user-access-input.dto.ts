import { Field, InputType } from "@nestjs/graphql";
import { IsArray, IsBoolean, IsEnum, IsOptional } from "class-validator";
import { IsUUID } from "../../../../common/validation/is-uuid.decorator";
import { UserGroup } from "../../enums/user-group.enum";
import { PageAccessKey } from "../../../auth/enums/page-access-key.enum";

@InputType()
export class AdminUpdateUserAccessInputDto {
  @Field()
  @IsUUID()
  idUsers!: string;

  @Field(() => UserGroup, { nullable: true })
  @IsOptional()
  @IsEnum(UserGroup)
  group?: UserGroup;

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  status?: boolean;

  @Field(() => [PageAccessKey], { nullable: true })
  @IsOptional()
  @IsArray()
  @IsEnum(PageAccessKey, { each: true })
  pagePermissions?: PageAccessKey[];

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  useGroupDefaults?: boolean;
}
