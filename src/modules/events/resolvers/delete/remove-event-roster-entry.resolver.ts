import { Args, Mutation, Resolver } from "@nestjs/graphql";
import { CurrentUser } from "../../../../common/decorators/current-user.decorator";
import { RequirePermissions } from "../../../auth/decorators/require-permissions.decorator";
import { AuthPermission } from "../../../auth/enums/auth-permission.enum";
import { RESPONSE_MESSAGES } from "../../../../common/responses/catalogs/response-messages.catalog";
import { SuccessResponseDto } from "../../../../common/responses/dtos/success-response.dto";
import { buildSuccessResponse } from "../../../../common/responses/helpers/response.helper";
import { RemoveEventRosterEntryInputDto } from "../../dtos/delete/remove-event-roster-entry-input.dto";
import { RemoveEventRosterEntryService } from "../../services/delete/remove-event-roster-entry.service";

@Resolver(() => SuccessResponseDto)
export class RemoveEventRosterEntryResolver {
  constructor(
    private readonly removeEventRosterEntryService: RemoveEventRosterEntryService,
  ) {}

  @Mutation(() => SuccessResponseDto, { name: "removeEventRosterEntry" })
  @RequirePermissions(AuthPermission.MANAGE_BUDGETS)
  async removeEventRosterEntry(
    @CurrentUser() user: unknown,
    @Args("input") input: RemoveEventRosterEntryInputDto,
  ) {
    await this.removeEventRosterEntryService.execute(
      (user as { idUsers: string }).idUsers,
      input.idEventRosterEntries,
    );

    return buildSuccessResponse(RESPONSE_MESSAGES.events.rosterEntryRemoved);
  }
}
