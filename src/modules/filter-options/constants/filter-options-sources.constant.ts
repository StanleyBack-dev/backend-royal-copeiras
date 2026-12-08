import { AuthPermission } from "../../auth/enums/auth-permission.enum";
import { FilterOptionsList } from "../enums/filter-options-list.enum";

/**
 * Per list: the permission to read it and, per kind of record it filters by,
 * the SQL that selects the ids referenced by the list. Each one mirrors how
 * the list itself applies that filter.
 */
export interface FilterOptionsSource {
  permission: AuthPermission;
  leadIds?: string;
  customerIds?: string;
  budgetIds?: string;
  contractIds?: string;
  eventIds?: string;
}

// The signatures list finds a pending contract's customer by the document of
// its lead (the contract only gets its customer once signed).
const SIGNATURE_CUSTOMER_IDS = `
  SELECT c.idtb_customers FROM tb_contracts c
  WHERE c.idtb_contracts IN (SELECT idtb_contracts FROM tb_signatures)
  UNION
  SELECT cu.idtb_customers FROM tb_customers cu
  JOIN tb_leads l ON l.document = cu.document
  JOIN tb_contracts c ON c.idtb_leads = l.idtb_leads
  WHERE c.idtb_contracts IN (SELECT idtb_contracts FROM tb_signatures)
`;

export const FILTER_OPTIONS_SOURCES: Record<
  FilterOptionsList,
  FilterOptionsSource
> = {
  [FilterOptionsList.BUDGETS]: {
    permission: AuthPermission.READ_BUDGETS,
    leadIds: "SELECT idtb_leads FROM tb_budgets",
    budgetIds: "SELECT idtb_budgets FROM tb_budgets",
    contractIds:
      "SELECT idtb_contracts FROM tb_contracts WHERE idtb_budgets IS NOT NULL",
  },
  [FilterOptionsList.CONTRACTS]: {
    permission: AuthPermission.READ_BUDGETS,
    leadIds: "SELECT idtb_leads FROM tb_contracts",
    customerIds: "SELECT idtb_customers FROM tb_contracts",
    budgetIds: "SELECT idtb_budgets FROM tb_contracts",
    contractIds: "SELECT idtb_contracts FROM tb_contracts",
  },
  [FilterOptionsList.EVENTS]: {
    permission: AuthPermission.READ_BUDGETS,
    customerIds: "SELECT idtb_customers FROM tb_events",
    contractIds: "SELECT idtb_contracts FROM tb_events",
    eventIds: "SELECT idtb_events FROM tb_events",
  },
  [FilterOptionsList.PAYMENTS]: {
    permission: AuthPermission.MANAGE_BUDGETS,
    leadIds: "SELECT idtb_leads FROM tb_payments",
    budgetIds: "SELECT idtb_budgets FROM tb_payments",
    contractIds: "SELECT idtb_contracts FROM tb_payments",
  },
  [FilterOptionsList.SIGNATURES]: {
    permission: AuthPermission.READ_BUDGETS,
    customerIds: SIGNATURE_CUSTOMER_IDS,
    contractIds: "SELECT idtb_contracts FROM tb_signatures",
  },
};
