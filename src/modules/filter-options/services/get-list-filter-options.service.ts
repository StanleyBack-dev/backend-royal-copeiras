import { Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";
import { AuthorizationService } from "../../auth/services/authorization.service";
import { FILTER_OPTIONS_SOURCES } from "../constants/filter-options-sources.constant";
import { FilterOptionDto } from "../dtos/filter-option.dto";
import { ListFilterOptionsResponseDto } from "../dtos/list-filter-options-response.dto";
import { FilterOptionsList } from "../enums/filter-options-list.enum";

interface OptionRow {
  value: string;
  label: string;
  description: string | null;
}

/** How each kind of record is shown as an option. */
const OPTION_QUERIES = {
  leads: (ids: string) => `
    SELECT idtb_leads AS value, name AS label,
      COALESCE(NULLIF(phone, ''), NULLIF(email, '')) AS description
    FROM tb_leads WHERE idtb_leads IN (${ids})
    ORDER BY name`,
  customers: (ids: string) => `
    SELECT idtb_customers AS value, name AS label,
      NULLIF(phone, '') AS description
    FROM tb_customers WHERE idtb_customers IN (${ids})
    ORDER BY name`,
  budgets: (ids: string) => `
    SELECT idtb_budgets AS value, budget_number AS label, NULL AS description
    FROM tb_budgets WHERE idtb_budgets IN (${ids})
    ORDER BY budget_number DESC`,
  contracts: (ids: string) => `
    SELECT idtb_contracts AS value, contract_number AS label, NULL AS description
    FROM tb_contracts WHERE idtb_contracts IN (${ids})
    ORDER BY contract_number DESC`,
};

@Injectable()
export class GetListFilterOptionsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly authorizationService: AuthorizationService,
  ) {}

  async execute(
    userId: string,
    list: FilterOptionsList,
  ): Promise<ListFilterOptionsResponseDto> {
    const source = FILTER_OPTIONS_SOURCES[list];
    await this.authorizationService.assertPermissionForUserId(
      userId,
      source.permission,
    );

    const [leads, customers, budgets, contracts] = await Promise.all([
      this.options(OPTION_QUERIES.leads, source.leadIds),
      this.options(OPTION_QUERIES.customers, source.customerIds),
      this.options(OPTION_QUERIES.budgets, source.budgetIds),
      this.options(OPTION_QUERIES.contracts, source.contractIds),
    ]);

    return { leads, customers, budgets, contracts };
  }

  private async options(
    query: (ids: string) => string,
    ids?: string,
  ): Promise<FilterOptionDto[]> {
    if (!ids) return [];

    const rows = await this.dataSource.query<OptionRow[]>(query(ids));
    return rows.map((row) => ({
      value: row.value,
      label: row.label,
      description: row.description ?? undefined,
    }));
  }
}
