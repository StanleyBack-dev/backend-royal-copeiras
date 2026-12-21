import { Args, Mutation, Resolver } from "@nestjs/graphql";
import { CurrentUser } from "../../../../common/decorators/current-user.decorator";
import { RequirePermissions } from "../../../auth/decorators/require-permissions.decorator";
import { AuthPermission } from "../../../auth/enums/auth-permission.enum";
import { RESPONSE_MESSAGES } from "../../../../common/responses/catalogs/response-messages.catalog";
import { buildDataResponse } from "../../../../common/responses/helpers/response.helper";
import { SendEventRosterEmailInputDto } from "../../dtos/share/send-event-roster-email-input.dto";
import { SendEventRosterEmailMutationResponseDto } from "../../dtos/share/send-event-roster-email-mutation-response.dto";
import { SendEventRosterEmailService } from "../../services/share/send-event-roster-email.service";

@Resolver(() => SendEventRosterEmailMutationResponseDto)
export class SendEventRosterEmailResolver {
  constructor(
    private readonly sendEventRosterEmailService: SendEventRosterEmailService,
  ) {}

  @Mutation(() => SendEventRosterEmailMutationResponseDto, {
    name: "sendEventRosterEmail",
  })
  @RequirePermissions(AuthPermission.MANAGE_BUDGETS)
  async sendEventRosterEmail(
    @CurrentUser() user: unknown,
    @Args("input") input: SendEventRosterEmailInputDto,
  ) {
    const result = await this.sendEventRosterEmailService.execute(
      (user as { idUsers: string }).idUsers,
      input,
    );

    return buildDataResponse(result, RESPONSE_MESSAGES.events.rosterEmailSent);
  }
}
