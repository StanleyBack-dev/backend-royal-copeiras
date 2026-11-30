import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateIdempotencyKeysTable20261201100000 implements MigrationInterface {
  name = "CreateIdempotencyKeysTable20261201100000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS tb_idempotency_keys (
        idtb_idempotency_keys uuid PRIMARY KEY DEFAULT (md5(random()::text || clock_timestamp()::text)::uuid),
        idtb_users uuid NOT NULL REFERENCES tb_users(idtb_users) ON DELETE CASCADE,
        scope varchar(80) NOT NULL,
        idempotency_key varchar(120) NOT NULL,
        request_fingerprint varchar(64) NOT NULL,
        status varchar(20) NOT NULL,
        response_body jsonb,
        lock_token uuid,
        locked_until timestamp,
        attempts int NOT NULL DEFAULT 1,
        expires_at timestamp NOT NULL,
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        CONSTRAINT chk_idempotency_keys_status
          CHECK (status IN ('PROCESSING', 'COMPLETED', 'FAILED'))
      )
    `);

    // This index is what makes the claim atomic (ON CONFLICT target).
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_idempotency_keys_user_scope_key
        ON tb_idempotency_keys (idtb_users, scope, idempotency_key)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_idempotency_keys_expires_at
        ON tb_idempotency_keys (expires_at)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS tb_idempotency_keys`);
  }
}
