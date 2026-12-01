import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * The signature code before the request saga (November 2026) stored the
 * signers in the order the provider listed them, but took their type and
 * document from the order they were sent. So the row of the company became
 * the "CLIENT" one, with the document of the client, and the other way round.
 *
 * The provider's id of the signer is what ties a row to a person (the webhooks
 * are matched by it). The company signs every envelope with the same id, so it
 * is the one present in most envelopes. In each old envelope with exactly two
 * rows, one of them with that id, this:
 *   - gives the rows their type and position;
 *   - swaps back the documents, which followed the wrong type;
 *   - swaps back name and e-mail in the few rows where they were mixed too.
 *
 * Status, dates, IP and link belong to the provider's id and stay untouched.
 * The original values are kept in tb_signature_identity_backups. Running it
 * again changes nothing: a fixed envelope no longer matches.
 */
export class FixSignatureSignerIdentity20261204130000 implements MigrationInterface {
  name = "FixSignatureSignerIdentity20261204130000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS tb_signature_identity_backups (
        idtb_signatures uuid PRIMARY KEY,
        signer_type text,
        signer_index int,
        signed_by_name text,
        signed_by_email text,
        signed_by_document text,
        created_at timestamp NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE TEMPORARY TABLE signature_identity_fixes ON COMMIT DROP AS
      WITH envelopes AS (
        SELECT envelope_id
        FROM tb_signatures
        GROUP BY envelope_id
        HAVING count(*) = 2 AND count(provider_signer_id) = 2
      ),
      rows_of_pairs AS (
        SELECT s.*
        FROM tb_signatures s
        JOIN envelopes USING (envelope_id)
      ),
      company AS (
        SELECT provider_signer_id
        FROM rows_of_pairs
        GROUP BY provider_signer_id
        HAVING count(DISTINCT envelope_id) > 1
          AND count(DISTINCT envelope_id) * 2 > (SELECT count(*) FROM envelopes)
      ),
      company_email AS (
        SELECT lower(trim(r.signed_by_email)) AS email
        FROM rows_of_pairs r
        JOIN company USING (provider_signer_id)
        GROUP BY 1
        ORDER BY count(*) DESC
        LIMIT 1
      )
      SELECT
        co.idtb_signatures AS company_row,
        cl.idtb_signatures AS client_row,
        (
          lower(trim(co.signed_by_email)) IS DISTINCT FROM company_email.email
          AND lower(trim(cl.signed_by_email)) = company_email.email
        ) AS is_name_mixed
      FROM rows_of_pairs co
      JOIN company ON company.provider_signer_id = co.provider_signer_id
      JOIN rows_of_pairs cl
        ON cl.envelope_id = co.envelope_id
        AND cl.idtb_signatures <> co.idtb_signatures
        AND cl.provider_signer_id <> co.provider_signer_id
      CROSS JOIN company_email
      WHERE co.signer_type = 'CLIENT'
        AND cl.signer_type = 'COMPANY'
        AND co.idtb_signature_requests IS NULL
        AND cl.idtb_signature_requests IS NULL
    `);

    await queryRunner.query(`
      INSERT INTO tb_signature_identity_backups
        (idtb_signatures, signer_type, signer_index, signed_by_name, signed_by_email, signed_by_document)
      SELECT s.idtb_signatures, s.signer_type::text, s.signer_index, s.signed_by_name, s.signed_by_email, s.signed_by_document
      FROM tb_signatures s
      JOIN signature_identity_fixes f
        ON s.idtb_signatures IN (f.company_row, f.client_row)
      ON CONFLICT (idtb_signatures) DO NOTHING
    `);

    // Both rows of a pair at once: each one takes what the other had.
    await queryRunner.query(`
      UPDATE tb_signatures s
      SET
        signer_type = other.signer_type,
        signer_index = other.signer_index,
        signed_by_document = other.signed_by_document,
        signed_by_name = CASE WHEN f.is_name_mixed THEN other.signed_by_name ELSE s.signed_by_name END,
        signed_by_email = CASE WHEN f.is_name_mixed THEN other.signed_by_email ELSE s.signed_by_email END
      FROM signature_identity_fixes f
      JOIN tb_signatures other
        ON other.idtb_signatures IN (f.company_row, f.client_row)
      WHERE s.idtb_signatures IN (f.company_row, f.client_row)
        AND s.idtb_signatures <> other.idtb_signatures
    `);

    await queryRunner.query(`DROP TABLE signature_identity_fixes`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE tb_signatures s
      SET
        signer_type = b.signer_type::tb_signatures_signer_type_enum,
        signer_index = b.signer_index,
        signed_by_name = b.signed_by_name,
        signed_by_email = b.signed_by_email,
        signed_by_document = b.signed_by_document
      FROM tb_signature_identity_backups b
      WHERE b.idtb_signatures = s.idtb_signatures
    `);
    await queryRunner.query(
      `DROP TABLE IF EXISTS tb_signature_identity_backups`,
    );
  }
}
