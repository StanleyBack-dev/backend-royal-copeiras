import { Repository } from "typeorm";
import { GetBudgetsInputDto } from "../../dtos/get/get-budgets-input.dto";
import { BudgetsEntity } from "../../entities/budgets.entity";
import { GetBudgetsValidator } from "../../validators/get/get-budgets.validator";
import { BudgetStatus } from "../../enums/budget-status.enum";

describe("GetBudgetsInputDto", () => {
  it("should allow empty input", () => {
    const input = new GetBudgetsInputDto();
    expect(input).toBeDefined();
  });

  it("should allow optional filters", () => {
    const input = new GetBudgetsInputDto();
    input.idBudgets = "uuid-mock";
    input.status = BudgetStatus.SENT;
    input.startDate = "2026-01-01";
    input.endDate = "2026-12-31";

    expect(input.idBudgets).toBe("uuid-mock");
    expect(input.status).toBe(BudgetStatus.SENT);
  });
});

describe("GetBudgetsValidator", () => {
  it("should order the page by the budget only and sort the items of each one", async () => {
    const budget = {
      items: [{ sortOrder: 2 }, { sortOrder: 0 }, { sortOrder: 1 }],
    } as BudgetsEntity;
    const queryBuilder = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      leftJoin: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[budget], 136]),
    };
    const repo = {
      createQueryBuilder: () => queryBuilder,
    } as unknown as Repository<BudgetsEntity>;

    const result = await GetBudgetsValidator.validateAndFetchRecords(
      "user-1",
      { page: 1, limit: 10 },
      repo,
    );

    expect(queryBuilder.orderBy).toHaveBeenCalledWith(
      "budget.createdAt",
      "DESC",
    );
    expect(queryBuilder.addOrderBy).not.toHaveBeenCalled();
    expect(result.total).toBe(136);
    expect(result.hasNextPage).toBe(true);
    expect(result.items[0].items?.map((item) => item.sortOrder)).toEqual([
      0, 1, 2,
    ]);
  });
});
