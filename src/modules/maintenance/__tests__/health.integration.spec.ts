import { DataSource } from "typeorm";
import { HealthService } from "../services/health.service";

/** Runs against a throwaway PostgreSQL (TEST_DATABASE_URL); skipped otherwise. */
const url = process.env.TEST_DATABASE_URL;

(url ? describe : describe.skip)("Health (PostgreSQL)", () => {
  jest.setTimeout(60000);

  const schema = `health_test_${Date.now()}`;
  let dataSource: DataSource;

  beforeAll(async () => {
    dataSource = await new DataSource({
      type: "postgres",
      url,
      extra: { options: `-c search_path=${schema}` },
    }).initialize();
    await dataSource.query(`CREATE SCHEMA ${schema}`);
    await dataSource.query(
      `CREATE TABLE migrations (id serial, timestamp bigint, name varchar)`,
    );
  });

  afterAll(async () => {
    await dataSource?.query(`DROP SCHEMA ${schema} CASCADE`);
    await dataSource?.destroy();
  });

  it("answers null when nothing was migrated", async () => {
    expect(await new HealthService(dataSource).check()).toEqual({
      lastMigration: null,
    });
  });

  it("answers the newest migration, not an old one with 13 digits", async () => {
    // The same rows of production: TypeORM stores the last 13 digits.
    await dataSource.query(
      `INSERT INTO migrations (timestamp, name) VALUES
       (261204100000, 'CreateSignatureCancellationsTable20261204100000'),
       (261203100000, 'CreateSignatureWebhookEventsTable20261203100000'),
       (1719169200000, 'AddSignerTypeAndFixSignatureDates1719169200000')`,
    );

    expect(await new HealthService(dataSource).check()).toEqual({
      lastMigration: "CreateSignatureCancellationsTable20261204100000",
    });
  });
});
