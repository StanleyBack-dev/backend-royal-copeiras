import { createDataResponseDto } from "../../../../common/responses/factories/create-data-response.dto";
import { ApplyEventRosterResponseDto } from "./apply-event-roster-response.dto";

export const ApplyEventRosterMutationResponseDto = createDataResponseDto(
  ApplyEventRosterResponseDto,
  "ApplyEventRosterMutationResponseDto",
);
