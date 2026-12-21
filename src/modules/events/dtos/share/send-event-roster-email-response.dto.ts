import { Field, Int, ObjectType } from "@nestjs/graphql";

@ObjectType()
export class SendEventRosterEmailResponseDto {
  @Field()
  idEvents!: string;

  @Field(() => Int)
  sentCount!: number;

  /** Listed employees with no e-mail registered. */
  @Field(() => [String])
  employeesWithoutEmail!: string[];

  /** Addresses the provider refused. */
  @Field(() => [String])
  failedEmails!: string[];
}
