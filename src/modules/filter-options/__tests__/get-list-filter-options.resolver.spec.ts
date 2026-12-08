import type { AuthenticatedUser } from "../../auth/interfaces/auth-token-payload.interface";
import { FilterOptionsList } from "../enums/filter-options-list.enum";
import { GetListFilterOptionsResolver } from "../resolvers/get-list-filter-options.resolver";
import { GetListFilterOptionsService } from "../services/get-list-filter-options.service";

describe("GetListFilterOptionsResolver", () => {
  it("asks the service for the options of the list, as the user", async () => {
    const options = {
      leads: [],
      customers: [],
      budgets: [],
      contracts: [],
      events: [],
    };
    const execute = jest.fn().mockResolvedValue(options);
    const resolver = new GetListFilterOptionsResolver({
      execute,
    } as unknown as GetListFilterOptionsService);

    const result = await resolver.listFilterOptions(
      { idUsers: "user-1" } as AuthenticatedUser,
      FilterOptionsList.SIGNATURES,
    );

    expect(execute).toHaveBeenCalledWith(
      "user-1",
      FilterOptionsList.SIGNATURES,
    );
    expect(result).toBe(options);
  });
});
