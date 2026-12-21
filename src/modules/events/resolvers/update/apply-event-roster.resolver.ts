import { Args, Mutation, Resolver } from "@nestjs/graphql";
import { CurrentUser } from "../../../../common/decorators/current-user.decorator";
import { RequirePermissions } from "../../../auth/decorators/require-permissions.decorator";
import { AuthPermission } from "../../../auth/enums/auth-permission.enum";
import { RESPONSE_MESSAGES } from "../../../../common/responses/catalogs/response-messages.catalog";
import { buildDataResponse } from "../../../../common/responses/helpers/response.helper";
import { ApplyEventRosterInputDto } from "../../dtos/update/apply-event-roster-input.dto";
import { ApplyEventRosterMutationResponseDto } from "../../dtos/update/apply-event-roster-mutation-response.dto";
import { ApplyEventRosterService } from "../../services/update/apply-event-roster.service";

@Resolver(() => ApplyEventRosterMutationResponseDto)
export class ApplyEventRosterResolver {
  constructor(
    private readonly applyEventRosterService: ApplyEventRosterService,
  ) {}

  @Mutation(() => ApplyEventRosterMutationResponseDto, {
    name: "applyEventRoster",
  })
  @RequirePermissions(AuthPermission.MANAGE_BUDGETS)
  async applyEventRoster(
    @CurrentUser() user: unknown,
    @Args("input") input: ApplyEventRosterInputDto,
  ) {
    const result = await this.applyEventRosterService.execute(
      (user as { idUsers: string }).idUsers,
      input.idEvents,
    );

    return buildDataResponse(result, RESPONSE_MESSAGES.events.rosterApplied);
  }
}
