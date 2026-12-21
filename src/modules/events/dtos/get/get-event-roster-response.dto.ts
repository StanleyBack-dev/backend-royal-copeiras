import { Field, ObjectType } from "@nestjs/graphql";
import { EventRosterEntryResponseDto } from "./event-roster-entry-response.dto";

@ObjectType()
export class GetEventRosterResponseDto {
  @Field()
  idEvents!: string;

  @Field(() => [EventRosterEntryResponseDto])
  entries!: EventRosterEntryResponseDto[];
}
