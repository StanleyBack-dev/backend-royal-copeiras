import { toTitleCase } from "../../../../utils/text/to-title-case.util";

const TITLE_CASE_FIELDS = [
  "name",
  "legalName",
  "address",
  "addressStreet",
  "addressNumber",
  "addressComplement",
  "addressNeighborhood",
  "addressCity",
] as const;

type LeadTextField =
  | (typeof TITLE_CASE_FIELDS)[number]
  | "email"
  | "addressState";

/**
 * What a person typed about a lead, as it goes in the documents: names and
 * addresses capitalized, e-mail in lowercase and state in capitals. Only
 * touches the fields that came.
 */
export function normalizeLeadInput<
  T extends Partial<Record<LeadTextField, string | null | undefined>>,
>(input: T): T {
  const normalized: Partial<Record<LeadTextField, string>> = {};

  for (const field of TITLE_CASE_FIELDS) {
    const value = input[field];
    if (value) normalized[field] = toTitleCase(value);
  }

  if (input.email) normalized.email = input.email.trim().toLowerCase();
  if (input.addressState) {
    normalized.addressState = input.addressState.trim().toUpperCase();
  }

  return { ...input, ...normalized };
}
