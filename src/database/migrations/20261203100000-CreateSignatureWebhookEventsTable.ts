import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateSignatureWebhookEventsTable20261203100000 implements MigrationInterface {
  name = "CreateSignatureWebhookEventsTable20261203100000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS tb_signature_webhook_events (
        idtb_signature_webhook_events uuid PRIMARY KEY DEFAULT (md5(random()::text || clock_timestamp()::text)::uuid),
        delivery_key varchar(200) NOT NULL,
        event_name varchar(80) NOT NULL,
        envelope_id varchar(120),
        payload jsonb NOT NULL,
        status varchar(20) NOT NULL,
        attempts int NOT NULL DEFAULT 1,
        last_error text,
        processed_at timestamp,
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        CONSTRAINT chk_signature_webhook_events_status
          CHECK (status IN ('RECEIVED', 'PROCESSED', 'IGNORED', 'FAILED'))
      )
    `);

    // One row per delivery: this is what recognizes a repeated one.
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_signature_webhook_events_delivery
        ON tb_signature_webhook_events (delivery_key)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_signature_webhook_events_envelope
        ON tb_signature_webhook_events (envelope_id)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS tb_signature_webhook_events`);
  }
}
