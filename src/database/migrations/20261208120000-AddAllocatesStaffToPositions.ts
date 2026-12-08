import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Some positions (cargos) are billed services, not people: their budget lines
 * must not become staffing slots on the event.
 *
 * - `tb_positions.allocates_staff` (default true) says whether a position puts
 *   people on the event. The positions the business named as services start
 *   as false, the legacy "Papel Higiênico e Papel Toalha" included.
 * - Empty allocation slots (no employee, nothing paid) of those positions are
 *   removed from the existing events. Slots that already hold an employee or a
 *   payment are left alone so no team cost silently disappears.
 *
 * `down` drops the column; removed empty slots are not recreated, as they
 * carried no data.
 */
const SERVICE_POSITION_NORMALIZED_NAMES = [
  "kits de banheiro",
  "lixeiras",
  "hora extras adicionais",
  "consultoria",
  "papel higienico e papel toalha",
];

export class AddAllocatesStaffToPositions20261208120000 implements MigrationInterface {
  name = "AddAllocatesStaffToPositions20261208120000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable("tb_positions"))) {
      return;
    }

    if (!(await queryRunner.hasColumn("tb_positions", "allocates_staff"))) {
      await queryRunner.query(`
        ALTER TABLE tb_positions
        ADD COLUMN allocates_staff boolean NOT NULL DEFAULT true
      `);
    }

    await queryRunner.query(
      `
        UPDATE tb_positions
        SET allocates_staff = false, updated_at = now()
        WHERE normalized_name = ANY($1)
          AND allocates_staff = true
      `,
      [SERVICE_POSITION_NORMALIZED_NAMES],
    );

    const hasSlots =
      (await queryRunner.hasTable("tb_event_assignments")) &&
      (await queryRunner.hasTable("tb_budget_items"));
    if (!hasSlots) {
      return;
    }

    await queryRunner.query(`
      DELETE FROM tb_event_assignments ea
      USING tb_budget_items bi
      JOIN tb_positions p ON p.idtb_positions = bi.idtb_positions
      WHERE ea.idtb_budget_items = bi.idtb_budget_items
        AND ea.idtb_employees IS NULL
        AND ea.employee_payment = 0
        AND p.allocates_staff = false
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable("tb_positions"))) {
      return;
    }

    await queryRunner.query(`
      ALTER TABLE tb_positions DROP COLUMN IF EXISTS allocates_staff
    `);
  }
}
