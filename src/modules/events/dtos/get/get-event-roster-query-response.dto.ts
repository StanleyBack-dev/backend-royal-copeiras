import { createDataResponseDto } from "../../../../common/responses/factories/create-data-response.dto";
import { GetEventRosterResponseDto } from "./get-event-roster-response.dto";

export const GetEventRosterQueryResponseDto = createDataResponseDto(
  GetEventRosterResponseDto,
  "GetEventRosterQueryResponseDto",
);
