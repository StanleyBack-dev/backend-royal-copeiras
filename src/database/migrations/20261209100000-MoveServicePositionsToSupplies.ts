import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Some positions (cargos) are materials, not people, and one is not an item
 * at all:
 *
 * - "Kits de banheiro", "Lixeiras" and "Papel Higiênico e Papel Toalha" move
 *   to the supplies catalog. A supply that already exists is kept as is
 *   ("Papel higiênico" stands for the paper one). Budget lines of open budgets
 *   (not rejected, expired or canceled, and whose contract is not signed,
 *   closed or canceled) become SUPPLY lines of that supply, keeping their
 *   description, quantity and prices. Lines of signed documents are left
 *   untouched so their text never changes. The positions are deactivated.
 * - "Hora extras adicionais" is removed: its budget lines keep their text and
 *   price without a position, and an event gives no slot to such a line.
 *
 * `down` is a no-op: the converted lines and the removed position are not
 * restored, as nothing tells them apart from lines created as supplies.
 */
const MOVED_POSITIONS: Array<{ position: string; supply: string }> = [
  { position: "kits de banheiro", supply: "kits de banheiro" },
  { position: "lixeiras", supply: "lixeiras" },
  { position: "papel higienico e papel toalha", supply: "papel higienico" },
];

const REMOVED_POSITION = "hora extras adicionais";

const DEFAULT_SUPPLY_UNIT = "unidade";

export class MoveServicePositionsToSupplies20261209100000 implements MigrationInterface {
  name = "MoveServicePositionsToSupplies20261209100000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasTables =
      (await queryRunner.hasTable("tb_positions")) &&
      (await queryRunner.hasTable("tb_supplies")) &&
      (await queryRunner.hasTable("tb_budget_items"));
    if (!hasTables) {
      return;
    }

    for (const { position, supply } of MOVED_POSITIONS) {
      await this.moveToSupply(queryRunner, position, supply);
    }

    await queryRunner.query(
      `
        UPDATE tb_budget_items SET idtb_positions = NULL, updated_at = now()
        WHERE idtb_positions IN (
          SELECT idtb_positions FROM tb_positions WHERE normalized_name = $1
        )
      `,
      [REMOVED_POSITION],
    );
    await queryRunner.query(
      `
        DELETE FROM tb_positions p
        WHERE p.normalized_name = $1
          AND NOT EXISTS (
            SELECT 1 FROM tb_employees e
            WHERE e.idtb_positions = p.idtb_positions
          )
      `,
      [REMOVED_POSITION],
    );
  }

  public async down(): Promise<void> {
    // Not reversible: see the class comment.
  }

  private async moveToSupply(
    queryRunner: QueryRunner,
    positionName: string,
    supplyName: string,
  ): Promise<void> {
    // The supply takes the position's display name when it is created here.
    await queryRunner.query(
      `
        INSERT INTO tb_supplies
          (idtb_users, name, normalized_name, default_unit, is_active)
        SELECT p.idtb_users, p.name, $2::varchar, $3::varchar, true
        FROM tb_positions p
        WHERE p.normalized_name = $1
          AND NOT EXISTS (
            SELECT 1 FROM tb_supplies s WHERE s.normalized_name = $2::varchar
          )
        LIMIT 1
      `,
      [positionName, supplyName, DEFAULT_SUPPLY_UNIT],
    );

    await queryRunner.query(
      `
        UPDATE tb_budget_items bi
        SET item_type = 'SUPPLY',
            idtb_supplies = s.idtb_supplies,
            idtb_positions = NULL,
            unit = COALESCE(s.default_unit, $3::varchar),
            service_gender = NULL,
            updated_at = now()
        FROM tb_positions p, tb_supplies s, tb_budgets b
        WHERE bi.idtb_positions = p.idtb_positions
          AND p.normalized_name = $1
          AND s.idtb_supplies = (
            SELECT idtb_supplies FROM tb_supplies
            WHERE normalized_name = $2::varchar
            ORDER BY created_at
            LIMIT 1
          )
          AND b.idtb_budgets = bi.idtb_budgets
          AND b.status NOT IN ('rejected', 'expired', 'canceled')
          AND NOT EXISTS (
            SELECT 1 FROM tb_contracts c
            WHERE c.idtb_budgets = b.idtb_budgets
              AND c.status IN ('signed', 'closed_without_signature', 'canceled')
          )
      `,
      [positionName, supplyName, DEFAULT_SUPPLY_UNIT],
    );

    await queryRunner.query(
      `
        UPDATE tb_positions
        SET is_active = false, allocates_staff = false, updated_at = now()
        WHERE normalized_name = $1
      `,
      [positionName],
    );
  }
}
