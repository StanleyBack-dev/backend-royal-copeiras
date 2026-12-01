import { Repository } from "typeorm";
import { AppException } from "../../../../common/exceptions/app-exception";
import { APP_ERRORS } from "../../../../common/exceptions/app-errors.catalog";
import { PaginatedResult } from "../../../../common/responses/interfaces/response.interface";
import {
  calculateHasNextPage,
  calculateTotalPages,
  resolvePagination,
} from "../../../../common/responses/helpers/pagination.helper";
import { ContractsEntity } from "../../../contracts/entities/contracts.entity";
import { BudgetsEntity } from "../../entities/budgets.entity";
import { GetBudgetsInputDto } from "../../dtos/get/get-budgets-input.dto";

export class GetBudgetsValidator {
  static async validateAndFetchRecords(
    userId: string,
    input: GetBudgetsInputDto,
    repo: Repository<BudgetsEntity>,
  ): Promise<PaginatedResult<BudgetsEntity>> {
    if (input.idBudgets) {
      const record = await repo.findOne({
        where: { idBudgets: input.idBudgets },
        relations: { items: { position: true, supply: true } },
      });

      if (!record) {
        throw AppException.from(APP_ERRORS.budgets.notFound, undefined);
      }

      return {
        items: [record],
        total: 1,
        currentPage: 1,
        limit: 1,
        totalPages: 1,
        hasNextPage: false,
      };
    }

    const { page, limit, skip } = resolvePagination(input.page, input.limit);

    const queryBuilder = repo
      .createQueryBuilder("budget")
      .leftJoinAndSelect("budget.items", "item")
      .leftJoinAndSelect("item.position", "position")
      .leftJoinAndSelect("item.supply", "supply");

    if (input.idLeads) {
      queryBuilder.andWhere("budget.idLeads = :idLeads", {
        idLeads: input.idLeads,
      });
    }

    if (input.idContracts) {
      queryBuilder.andWhere(
        (qb) =>
          `budget.idBudgets IN ${qb
            .subQuery()
            .select("contract.idBudgets")
            .from(ContractsEntity, "contract")
            .where("contract.idContracts = :idContracts")
            .getQuery()}`,
        { idContracts: input.idContracts },
      );
    }

    if (input.status) {
      queryBuilder.andWhere("budget.status = :status", {
        status: input.status,
      });
    }

    if (input.statuses?.length) {
      queryBuilder.andWhere("budget.status IN (:...statuses)", {
        statuses: input.statuses,
      });
    }

    if (input.startDate) {
      queryBuilder.andWhere("budget.issueDate >= :startDate", {
        startDate: input.startDate,
      });
    }

    if (input.endDate) {
      queryBuilder.andWhere("budget.issueDate <= :endDate", {
        endDate: input.endDate,
      });
    }

    // Only the budget's own columns order the page: ordering by a joined item
    // makes each item count as a row, so pages come short and the total wrong.
    const [records, total] = await queryBuilder
      .orderBy("budget.createdAt", "DESC")
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    for (const record of records) {
      record.items?.sort((left, right) => left.sortOrder - right.sortOrder);
    }

    return {
      items: records,
      total,
      currentPage: page,
      limit,
      totalPages: calculateTotalPages(limit, total),
      hasNextPage: calculateHasNextPage(page, limit, total),
    };
  }
}
