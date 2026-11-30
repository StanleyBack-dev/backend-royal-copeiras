import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateSignatureRequestsTable20261202100000 implements MigrationInterface {
  name = "CreateSignatureRequestsTable20261202100000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS tb_signature_requests (
        idtb_signature_requests uuid PRIMARY KEY DEFAULT (md5(random()::text || clock_timestamp()::text)::uuid),
        idtb_contracts uuid NOT NULL REFERENCES tb_contracts(idtb_contracts) ON DELETE CASCADE,
        provider varchar(80) NOT NULL,
        content_hash varchar(64) NOT NULL,
        step varchar(30) NOT NULL,
        envelope_id varchar(120),
        signer_ids jsonb,
        is_active boolean NOT NULL DEFAULT true,
        lock_token uuid,
        locked_until timestamp,
        attempts int NOT NULL DEFAULT 1,
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        CONSTRAINT chk_signature_requests_step
          CHECK (step IN ('STARTED', 'DOCUMENT_UPLOADED', 'COMPLETED'))
      )
    `);

    // At most one active request per contract; ended ones stay as history.
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_signature_requests_active_contract
        ON tb_signature_requests (idtb_contracts) WHERE is_active
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_signature_requests_envelope
        ON tb_signature_requests (envelope_id)
    `);

    await queryRunner.query(`
      ALTER TABLE tb_signatures
        ADD COLUMN IF NOT EXISTS idtb_signature_requests uuid
        REFERENCES tb_signature_requests(idtb_signature_requests) ON DELETE SET NULL
    `);
    // Existing rows keep a null request, which never conflicts: no signature
    // evidence has to be merged or deleted for this index to exist.
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_signatures_request_signer
        ON tb_signatures (idtb_signature_requests, signer_index)
    `);

    // A long link must not make a request fail after the e-mail has gone out.
    await queryRunner.query(`
      ALTER TABLE tb_signatures ALTER COLUMN signature_url TYPE text
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // signature_url stays as text: shrinking it could lose data.
    await queryRunner.query(`
      ALTER TABLE tb_signatures DROP COLUMN IF EXISTS idtb_signature_requests
    `);
    await queryRunner.query(`DROP TABLE IF EXISTS tb_signature_requests`);
  }
}
