import { Args, Query, Resolver } from "@nestjs/graphql";
import { CurrentUser } from "../../../../common/decorators/current-user.decorator";
import { RequirePermissions } from "../../../auth/decorators/require-permissions.decorator";
import { AuthPermission } from "../../../auth/enums/auth-permission.enum";
import { RESPONSE_MESSAGES } from "../../../../common/responses/catalogs/response-messages.catalog";
import { buildDataResponse } from "../../../../common/responses/helpers/response.helper";
import { GetEventRosterInputDto } from "../../dtos/get/get-event-roster-input.dto";
import { GetEventRosterQueryResponseDto } from "../../dtos/get/get-event-roster-query-response.dto";
import { GetEventRosterService } from "../../services/get/get-event-roster.service";

@Resolver(() => GetEventRosterQueryResponseDto)
export class GetEventRosterResolver {
  constructor(private readonly getEventRosterService: GetEventRosterService) {}

  @Query(() => GetEventRosterQueryResponseDto, { name: "getEventRoster" })
  @RequirePermissions(AuthPermission.READ_BUDGETS)
  async getEventRoster(
    @CurrentUser() user: unknown,
    @Args("input") input: GetEventRosterInputDto,
  ) {
    const roster = await this.getEventRosterService.execute(
      (user as { idUsers: string }).idUsers,
      input.idEvents,
    );

    return buildDataResponse(roster, RESPONSE_MESSAGES.events.rosterLoaded);
  }
}
