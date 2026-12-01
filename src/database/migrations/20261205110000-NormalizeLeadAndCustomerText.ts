import { MigrationInterface, QueryRunner } from "typeorm";
import { normalizeLeadInput } from "../../modules/leads/validators/base/normalize-lead-input.util";

const LEAD_COLUMNS = {
  name: "name",
  legalName: "legal_name",
  email: "email",
  address: "address",
  addressStreet: "address_street",
  addressNumber: "address_number",
  addressComplement: "address_complement",
  addressNeighborhood: "address_neighborhood",
  addressCity: "address_city",
  addressState: "address_state",
} as const;

const CUSTOMER_COLUMNS = {
  name: "name",
  email: "email",
  address: "address",
} as const;

type Columns = Readonly<Record<string, string>>;
type Row = Record<string, string | null>;

/** The registers made before the text was normalized on the way in. */
async function normalizeTable(
  queryRunner: QueryRunner,
  table: string,
  idColumn: string,
  columns: Columns,
): Promise<void> {
  const rows: Row[] = await queryRunner.query(
    `SELECT ${idColumn}, ${Object.values(columns).join(", ")} FROM ${table}`,
  );

  for (const row of rows) {
    const current = Object.fromEntries(
      Object.entries(columns).map(([field, column]) => [field, row[column]]),
    );
    const normalized: Row = normalizeLeadInput(current);
    const changed = Object.entries(columns).filter(
      ([field]) => normalized[field] !== current[field],
    );

    if (changed.length === 0) {
      continue;
    }

    const assignments = changed.map(
      ([, column], index) => `${column} = $${index + 2}`,
    );
    await queryRunner.query(
      `UPDATE ${table} SET ${assignments.join(", ")} WHERE ${idColumn} = $1`,
      [row[idColumn], ...changed.map(([field]) => normalized[field])],
    );
  }
}

export class NormalizeLeadAndCustomerText20261205110000 implements MigrationInterface {
  name = "NormalizeLeadAndCustomerText20261205110000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await normalizeTable(queryRunner, "tb_leads", "idtb_leads", LEAD_COLUMNS);
    await normalizeTable(
      queryRunner,
      "tb_customers",
      "idtb_customers",
      CUSTOMER_COLUMNS,
    );
  }

  public async down(): Promise<void> {
    // The text as it was typed is not kept.
  }
}
