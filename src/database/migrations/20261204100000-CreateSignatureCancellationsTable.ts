import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateSignatureCancellationsTable20261204100000 implements MigrationInterface {
  name = "CreateSignatureCancellationsTable20261204100000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    // No foreign key: what must be cancelled at the provider has to outlive a
    // contract deleted here.
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS tb_signature_cancellations (
        idtb_signature_cancellations uuid PRIMARY KEY DEFAULT (md5(random()::text || clock_timestamp()::text)::uuid),
        envelope_id varchar(120) NOT NULL,
        status varchar(20) NOT NULL DEFAULT 'PENDING',
        attempts int NOT NULL DEFAULT 0,
        next_attempt_at timestamp NOT NULL DEFAULT now(),
        last_error text,
        done_at timestamp,
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        CONSTRAINT chk_signature_cancellations_status
          CHECK (status IN ('PENDING', 'DONE', 'FAILED'))
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_signature_cancellations_envelope
        ON tb_signature_cancellations (envelope_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_signature_cancellations_due
        ON tb_signature_cancellations (next_attempt_at)
        WHERE status = 'PENDING'
    `);

    await queryRunner.query(`
      ALTER TABLE tb_signatures ADD COLUMN IF NOT EXISTS reconciled_at timestamp
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_signature_webhook_events_unfinished
        ON tb_signature_webhook_events (updated_at)
        WHERE status IN ('RECEIVED', 'FAILED')
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS idx_signature_webhook_events_unfinished`,
    );
    await queryRunner.query(
      `ALTER TABLE tb_signatures DROP COLUMN IF EXISTS reconciled_at`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS tb_signature_cancellations`);
  }
}
