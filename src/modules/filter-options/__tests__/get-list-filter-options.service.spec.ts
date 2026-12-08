import { DataSource } from "typeorm";
import { AuthPermission } from "../../auth/enums/auth-permission.enum";
import { AuthorizationService } from "../../auth/services/authorization.service";
import { FilterOptionsList } from "../enums/filter-options-list.enum";
import { GetListFilterOptionsService } from "../services/get-list-filter-options.service";

describe("GetListFilterOptionsService", () => {
  function setup() {
    const query = jest
      .fn()
      .mockResolvedValue([
        { value: "id-1", label: "CTR-2026-00001", description: null },
      ]);
    const assertPermissionForUserId = jest.fn().mockResolvedValue(undefined);
    const service = new GetListFilterOptionsService(
      { query } as unknown as DataSource,
      { assertPermissionForUserId } as unknown as AuthorizationService,
    );
    return { service, query, assertPermissionForUserId };
  }

  it("checks the permission of the list asked for", async () => {
    const { service, assertPermissionForUserId } = setup();

    await service.execute("user", FilterOptionsList.PAYMENTS);

    expect(assertPermissionForUserId).toHaveBeenCalledWith(
      "user",
      AuthPermission.MANAGE_BUDGETS,
    );
  });

  it("offers only the records referenced by the list", async () => {
    const { service, query } = setup();

    const result = await service.execute("user", FilterOptionsList.PAYMENTS);

    const sql = query.mock.calls.map(([text]) => String(text)).join("\n");
    expect(sql).toContain("SELECT idtb_contracts FROM tb_payments");
    expect(sql).toContain("SELECT idtb_budgets FROM tb_payments");
    expect(sql).toContain("SELECT idtb_leads FROM tb_payments");
    expect(result.contracts).toEqual([
      { value: "id-1", label: "CTR-2026-00001", description: undefined },
    ]);
  });

  it("does not query the kinds the list has no filter for", async () => {
    const { service, query } = setup();

    const result = await service.execute("user", FilterOptionsList.EVENTS);

    expect(query).toHaveBeenCalledTimes(2);
    expect(result.leads).toEqual([]);
    expect(result.budgets).toEqual([]);
  });
});
