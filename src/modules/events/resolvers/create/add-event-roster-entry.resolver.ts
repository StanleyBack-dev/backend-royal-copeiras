import { Args, Mutation, Resolver } from "@nestjs/graphql";
import { CurrentUser } from "../../../../common/decorators/current-user.decorator";
import { RequirePermissions } from "../../../auth/decorators/require-permissions.decorator";
import { AuthPermission } from "../../../auth/enums/auth-permission.enum";
import { RESPONSE_MESSAGES } from "../../../../common/responses/catalogs/response-messages.catalog";
import { buildDataResponse } from "../../../../common/responses/helpers/response.helper";
import { AddEventRosterEntryInputDto } from "../../dtos/create/add-event-roster-entry-input.dto";
import { EventRosterEntryMutationResponseDto } from "../../dtos/create/event-roster-entry-mutation-response.dto";
import { AddEventRosterEntryService } from "../../services/create/add-event-roster-entry.service";

@Resolver(() => EventRosterEntryMutationResponseDto)
export class AddEventRosterEntryResolver {
  constructor(
    private readonly addEventRosterEntryService: AddEventRosterEntryService,
  ) {}

  @Mutation(() => EventRosterEntryMutationResponseDto, {
    name: "addEventRosterEntry",
  })
  @RequirePermissions(AuthPermission.MANAGE_BUDGETS)
  async addEventRosterEntry(
    @CurrentUser() user: unknown,
    @Args("input") input: AddEventRosterEntryInputDto,
  ) {
    const entry = await this.addEventRosterEntryService.execute(
      (user as { idUsers: string }).idUsers,
      input,
    );

    return buildDataResponse(entry, RESPONSE_MESSAGES.events.rosterEntryAdded);
  }
}
