import { registerEnumType } from "@nestjs/graphql";

/** The lists whose filters offer related records (a lead, a contract...). */
export enum FilterOptionsList {
  BUDGETS = "BUDGETS",
  CONTRACTS = "CONTRACTS",
  EVENTS = "EVENTS",
  PAYMENTS = "PAYMENTS",
  SIGNATURES = "SIGNATURES",
}

registerEnumType(FilterOptionsList, {
  name: "FilterOptionsList",
});
