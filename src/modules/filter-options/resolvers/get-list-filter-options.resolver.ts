import { Args, Query, Resolver } from "@nestjs/graphql";
import { CurrentUser } from "../../../common/decorators/current-user.decorator";
import { RequirePermissions } from "../../auth/decorators/require-permissions.decorator";
import { AuthPermission } from "../../auth/enums/auth-permission.enum";
import type { AuthenticatedUser } from "../../auth/interfaces/auth-token-payload.interface";
import { ListFilterOptionsResponseDto } from "../dtos/list-filter-options-response.dto";
import { FilterOptionsList } from "../enums/filter-options-list.enum";
import { GetListFilterOptionsService } from "../services/get-list-filter-options.service";

@Resolver()
export class GetListFilterOptionsResolver {
  constructor(
    private readonly getListFilterOptionsService: GetListFilterOptionsService,
  ) {}

  /** The service checks the permission of the list asked for. */
  @Query(() => ListFilterOptionsResponseDto, { name: "listFilterOptions" })
  @RequirePermissions(AuthPermission.READ_BUDGETS)
  async listFilterOptions(
    @CurrentUser() user: AuthenticatedUser,
    @Args("list", { type: () => FilterOptionsList }) list: FilterOptionsList,
  ): Promise<ListFilterOptionsResponseDto> {
    return this.getListFilterOptionsService.execute(user.idUsers, list);
  }
}
