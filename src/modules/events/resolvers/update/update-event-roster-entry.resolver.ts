import { Args, Mutation, Resolver } from "@nestjs/graphql";
import { CurrentUser } from "../../../../common/decorators/current-user.decorator";
import { RequirePermissions } from "../../../auth/decorators/require-permissions.decorator";
import { AuthPermission } from "../../../auth/enums/auth-permission.enum";
import { RESPONSE_MESSAGES } from "../../../../common/responses/catalogs/response-messages.catalog";
import { buildDataResponse } from "../../../../common/responses/helpers/response.helper";
import { UpdateEventRosterEntryInputDto } from "../../dtos/update/update-event-roster-entry-input.dto";
import { EventRosterEntryMutationResponseDto } from "../../dtos/create/event-roster-entry-mutation-response.dto";
import { UpdateEventRosterEntryService } from "../../services/update/update-event-roster-entry.service";

@Resolver(() => EventRosterEntryMutationResponseDto)
export class UpdateEventRosterEntryResolver {
  constructor(
    private readonly updateEventRosterEntryService: UpdateEventRosterEntryService,
  ) {}

  @Mutation(() => EventRosterEntryMutationResponseDto, {
    name: "updateEventRosterEntry",
  })
  @RequirePermissions(AuthPermission.MANAGE_BUDGETS)
  async updateEventRosterEntry(
    @CurrentUser() user: unknown,
    @Args("input") input: UpdateEventRosterEntryInputDto,
  ) {
    const entry = await this.updateEventRosterEntryService.execute(
      (user as { idUsers: string }).idUsers,
      input,
    );

    return buildDataResponse(
      entry,
      RESPONSE_MESSAGES.events.rosterEntryUpdated,
    );
  }
}
