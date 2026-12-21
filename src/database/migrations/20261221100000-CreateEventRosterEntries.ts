import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Pre-event roster: the people expected to work each staffing line of an
 * event (position + day), with an invitation status and reserves, before the
 * paid allocation slots (`tb_event_assignments`) are filled.
 *
 * One entry per employee per event day is enforced by a unique index on
 * (event, employee, event_date_index).
 */
export class CreateEventRosterEntries20261221100000 implements MigrationInterface {
  name = "CreateEventRosterEntries20261221100000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE tb_event_roster_entries_status_enum
          AS ENUM ('invited', 'confirmed', 'declined');
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS tb_event_roster_entries (
        idtb_event_roster_entries uuid PRIMARY KEY
          DEFAULT (md5(random()::text || clock_timestamp()::text)::uuid),
        idtb_events uuid NOT NULL
          REFERENCES tb_events (idtb_events) ON DELETE CASCADE,
        idtb_budget_items uuid NOT NULL
          REFERENCES tb_budget_items (idtb_budget_items) ON DELETE CASCADE,
        idtb_employees uuid NOT NULL
          REFERENCES tb_employees (idtb_employees) ON DELETE CASCADE,
        event_date_index int NOT NULL DEFAULT 0,
        status tb_event_roster_entries_status_enum NOT NULL DEFAULT 'invited',
        is_reserve boolean NOT NULL DEFAULT false,
        notes text NULL,
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_event_roster_employee_day
      ON tb_event_roster_entries (idtb_events, idtb_employees, event_date_index)
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_event_roster_budget_item
      ON tb_event_roster_entries (idtb_budget_items)
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_event_roster_employee
      ON tb_event_roster_entries (idtb_employees)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS tb_event_roster_entries`);
    await queryRunner.query(
      `DROP TYPE IF EXISTS tb_event_roster_entries_status_enum`,
    );
  }
}
