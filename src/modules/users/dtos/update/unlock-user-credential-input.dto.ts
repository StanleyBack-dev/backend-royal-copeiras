import { Field, InputType } from "@nestjs/graphql";
import { IsUUID } from "../../../../common/validation/is-uuid.decorator";

@InputType()
export class UnlockUserCredentialInputDto {
  @Field()
  @IsUUID()
  idUsers!: string;
}
