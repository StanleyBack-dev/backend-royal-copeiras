import { createDataResponseDto } from "../../../../common/responses/factories/create-data-response.dto";
import { EventRosterEntryResponseDto } from "../get/event-roster-entry-response.dto";

export const EventRosterEntryMutationResponseDto = createDataResponseDto(
  EventRosterEntryResponseDto,
  "EventRosterEntryMutationResponseDto",
);
