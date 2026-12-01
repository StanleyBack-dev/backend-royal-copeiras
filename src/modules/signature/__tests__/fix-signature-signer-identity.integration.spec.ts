import { randomUUID } from "crypto";
import { join } from "path";
import { DataSource, QueryRunner } from "typeorm";
import { FixSignatureSignerIdentity20261204130000 } from "../../../database/migrations/20261204130000-FixSignatureSignerIdentity";

/** Runs against a throwaway PostgreSQL (TEST_DATABASE_URL); skipped otherwise. */
const url = process.env.TEST_DATABASE_URL;

const COMPANY_ID = "company-id";
const COMPANY = { name: "Company", email: "company@example.com", doc: "CO" };

(url ? describe : describe.skip)(
  "FixSignatureSignerIdentity (PostgreSQL)",
  () => {
    jest.setTimeout(60000);

    const schema = `signer_identity_test_${Date.now()}`;
    const migration = new FixSignatureSignerIdentity20261204130000();
    let dataSource: DataSource;
    let queryRunner: QueryRunner;

    async function insert(
      envelopeId: string,
      providerSignerId: string,
      signerType: "CLIENT" | "COMPANY",
      person: { name: string; email: string },
      document: string,
      requestId: string | null = null,
    ) {
      await queryRunner.query(
        `INSERT INTO tb_signatures (idtb_contracts, provider, envelope_id, status, signed_by_name, signed_by_email, signed_by_document, signature_url, provider_signer_id, signer_index, signer_type, idtb_signature_requests)
         VALUES ($1, 'assinafy', $2, 'PENDING', $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          randomUUID(),
          envelopeId,
          person.name,
          person.email,
          document,
          `url-of-${providerSignerId}`,
          providerSignerId,
          signerType === "CLIENT" ? 0 : 1,
          signerType,
          requestId,
        ],
      );
    }

    const client = (key: string) => ({
      name: `Client ${key}`,
      email: `${key}@example.com`,
    });

    const read = (): Promise<Record<string, unknown>[]> =>
      queryRunner.query(
        `SELECT envelope_id, provider_signer_id, signer_type::text, signer_index, signed_by_name, signed_by_email, signed_by_document, signature_url FROM tb_signatures ORDER BY envelope_id, provider_signer_id`,
      );

    beforeAll(async () => {
      const admin = await new DataSource({
        type: "postgres",
        url,
      }).initialize();
      await admin.query(
        `CREATE EXTENSION IF NOT EXISTS "uuid-ossp" SCHEMA public`,
      );
      await admin.query(`CREATE SCHEMA ${schema}`);
      await admin.destroy();

      dataSource = await new DataSource({
        type: "postgres",
        url,
        schema,
        entities: [join(__dirname, "../../../**/*.entity.ts")],
        extra: { options: `-c search_path=${schema},public` },
      }).initialize();
      await dataSource.synchronize();
      await dataSource.query(`ALTER TABLE tb_signatures DISABLE TRIGGER ALL`);
    });

    afterAll(async () => {
      await dataSource?.query(`DROP SCHEMA ${schema} CASCADE`);
      await dataSource?.destroy();
    });

    beforeEach(async () => {
      queryRunner = dataSource.createQueryRunner();
      await queryRunner.startTransaction();
      // Swapped, as the old code stored it.
      for (const key of ["a", "b"]) {
        await insert(key, COMPANY_ID, "CLIENT", COMPANY, `doc-${key}`);
        await insert(key, `id-${key}`, "COMPANY", client(key), COMPANY.doc);
      }
      // Swapped, with the names mixed too.
      await insert("c", COMPANY_ID, "CLIENT", client("c"), "doc-c");
      await insert("c", "id-c", "COMPANY", COMPANY, COMPANY.doc);
    });

    afterEach(async () => {
      await queryRunner.rollbackTransaction();
      await queryRunner.release();
    });

    it("should tie type, name and document to the provider's id", async () => {
      await migration.up(queryRunner);

      for (const row of await read()) {
        const key = row.envelope_id as string;
        const isCompany = row.provider_signer_id === COMPANY_ID;

        expect(row).toMatchObject(
          isCompany
            ? {
                signer_type: "COMPANY",
                signer_index: 1,
                signed_by_name: COMPANY.name,
                signed_by_email: COMPANY.email,
                signed_by_document: COMPANY.doc,
              }
            : {
                signer_type: "CLIENT",
                signer_index: 0,
                signed_by_name: `Client ${key}`,
                signed_by_email: `${key}@example.com`,
                signed_by_document: `doc-${key}`,
              },
        );
        expect(row.signature_url).toBe(`url-of-${row.provider_signer_id}`);
      }
    });

    it("should change nothing the second time", async () => {
      await migration.up(queryRunner);
      const once = await read();
      await migration.up(queryRunner);

      expect(await read()).toEqual(once);
    });

    it("should leave alone what the current code stored", async () => {
      await insert("d", "id-d", "CLIENT", client("d"), "doc-d", randomUUID());
      await insert("d", COMPANY_ID, "COMPANY", COMPANY, COMPANY.doc);
      const before = (await read()).filter((row) => row.envelope_id === "d");
      await migration.up(queryRunner);

      expect((await read()).filter((row) => row.envelope_id === "d")).toEqual(
        before,
      );
    });

    it("should change nothing when no id stands out as the company", async () => {
      await queryRunner.query(
        `DELETE FROM tb_signatures WHERE envelope_id <> 'a'`,
      );
      const before = await read();
      await migration.up(queryRunner);

      expect(await read()).toEqual(before);
    });

    it("should put the original values back", async () => {
      const before = await read();
      await migration.up(queryRunner);
      await migration.down(queryRunner);

      expect(await read()).toEqual(before);
    });
  },
);
