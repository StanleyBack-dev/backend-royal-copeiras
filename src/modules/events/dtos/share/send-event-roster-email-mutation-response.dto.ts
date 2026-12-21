import { createDataResponseDto } from "../../../../common/responses/factories/create-data-response.dto";
import { SendEventRosterEmailResponseDto } from "./send-event-roster-email-response.dto";

export const SendEventRosterEmailMutationResponseDto = createDataResponseDto(
  SendEventRosterEmailResponseDto,
  "SendEventRosterEmailMutationResponseDto",
);
