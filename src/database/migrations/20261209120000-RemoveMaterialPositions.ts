import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Finishes `MoveServicePositionsToSupplies`: the material positions were only
 * deactivated because lines of signed, closed or canceled documents still
 * pointed at them. Those lines now also become SUPPLY lines of the matching
 * supply (same description, quantity and prices), their empty event slots
 * are removed, and the positions are deleted.
 *
 * The signed document kept by the signature provider does not change; only a
 * PDF generated again by the app shows these lines as materials.
 *
 * `down` is a no-op: the deleted positions and converted lines are not
 * restored.
 */
const MOVED_POSITIONS: Array<{ position: string; supply: string }> = [
  { position: "kits de banheiro", supply: "kits de banheiro" },
  { position: "lixeiras", supply: "lixeiras" },
  { position: "papel higienico e papel toalha", supply: "papel higienico" },
];

const DEFAULT_SUPPLY_UNIT = "unidade";

export class RemoveMaterialPositions20261209120000 implements MigrationInterface {
  name = "RemoveMaterialPositions20261209120000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasTables =
      (await queryRunner.hasTable("tb_positions")) &&
      (await queryRunner.hasTable("tb_supplies")) &&
      (await queryRunner.hasTable("tb_budget_items"));
    if (!hasTables) {
      return;
    }

    for (const { position, supply } of MOVED_POSITIONS) {
      await this.removePosition(queryRunner, position, supply);
    }
  }

  public async down(): Promise<void> {
    // Not reversible: see the class comment.
  }

  private async removePosition(
    queryRunner: QueryRunner,
    positionName: string,
    supplyName: string,
  ): Promise<void> {
    const [supply]: Array<{ id: string; unit: string | null }> =
      await queryRunner.query(
        `
          SELECT idtb_supplies AS id, default_unit AS unit FROM tb_supplies
          WHERE normalized_name = $1::varchar
          ORDER BY created_at
          LIMIT 1
        `,
        [supplyName],
      );
    if (!supply) {
      // Nothing to move the lines to: the position stays as it is.
      return;
    }

    const lines = `
      SELECT bi.idtb_budget_items FROM tb_budget_items bi
      JOIN tb_positions p ON p.idtb_positions = bi.idtb_positions
      WHERE p.normalized_name = $1::varchar
    `;

    if (await queryRunner.hasTable("tb_event_assignments")) {
      await queryRunner.query(
        `
          DELETE FROM tb_event_assignments
          WHERE idtb_budget_items IN (${lines})
            AND idtb_employees IS NULL
            AND employee_payment = 0
        `,
        [positionName],
      );
    }

    await queryRunner.query(
      `
        UPDATE tb_budget_items
        SET item_type = 'SUPPLY',
            idtb_supplies = $2::uuid,
            idtb_positions = NULL,
            unit = COALESCE($3::varchar, $4::varchar),
            service_gender = NULL,
            updated_at = now()
        WHERE idtb_budget_items IN (${lines})
      `,
      [positionName, supply.id, supply.unit, DEFAULT_SUPPLY_UNIT],
    );

    await queryRunner.query(
      `
        DELETE FROM tb_positions p
        WHERE p.normalized_name = $1::varchar
          AND NOT EXISTS (
            SELECT 1 FROM tb_budget_items bi
            WHERE bi.idtb_positions = p.idtb_positions
          )
          AND NOT EXISTS (
            SELECT 1 FROM tb_employees e
            WHERE e.idtb_positions = p.idtb_positions
          )
      `,
      [positionName],
    );
  }
}
