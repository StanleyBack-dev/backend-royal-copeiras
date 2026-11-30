import { randomUUID } from "crypto";
import { DataSource } from "typeorm";
import { CreateIdempotencyKeysTable20261201100000 } from "../../../database/migrations/20261201100000-CreateIdempotencyKeysTable";
import { IdempotencyScope } from "../enums/idempotency-scope.enum";
import { IdempotencyKeyStoreService } from "../services/idempotency-key-store.service";
import { IdempotencyService } from "../services/idempotency.service";

/**
 * Concurrency can only be proven against a real PostgreSQL. Point
 * TEST_DATABASE_URL at a throwaway database to run it; skipped otherwise.
 * Everything lives in a schema of its own, dropped at the end.
 */
const url = process.env.TEST_DATABASE_URL;

(url ? describe : describe.skip)("Idempotency (PostgreSQL)", () => {
  const schema = `idempotency_test_${Date.now()}`;
  const userId = randomUUID();
  const migration = new CreateIdempotencyKeysTable20261201100000();

  // Two data sources stand in for two serverless instances.
  const instances: DataSource[] = [];
  let services: IdempotencyService[] = [];

  const operation = (overrides: { key?: string; payload?: unknown } = {}) => ({
    userId,
    scope: IdempotencyScope.SEND_CONTRACT_SIGNATURE_REQUEST,
    key: randomUUID(),
    payload: { idContracts: "c-1" },
    ...overrides,
  });

  const statusOf = (reason: unknown) =>
    (reason as { getStatus?: () => number }).getStatus?.();

  beforeAll(async () => {
    const admin = await new DataSource({ type: "postgres", url }).initialize();
    await admin.query(`CREATE SCHEMA ${schema}`);
    await admin.destroy();

    for (let index = 0; index < 2; index += 1) {
      instances.push(
        await new DataSource({
          type: "postgres",
          url,
          extra: { options: `-c search_path=${schema}`, max: 20 },
        }).initialize(),
      );
    }

    await instances[0].query(
      `CREATE TABLE tb_users (idtb_users uuid PRIMARY KEY)`,
    );
    await instances[0].query(`INSERT INTO tb_users VALUES ($1)`, [userId]);

    const runner = instances[0].createQueryRunner();
    await migration.up(runner);
    await migration.up(runner);
    await runner.release();

    services = instances.map(
      (instance) =>
        new IdempotencyService(new IdempotencyKeyStoreService(instance)),
    );
  });

  afterAll(async () => {
    await instances[0]?.query(`DROP SCHEMA ${schema} CASCADE`);
    await Promise.all(instances.map((instance) => instance.destroy()));
  });

  it("runs once for 40 simultaneous requests on two instances", async () => {
    const request = operation();
    const handler = jest.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 300));
      return { requestId: "env-1" };
    });

    const results = await Promise.allSettled(
      Array.from({ length: 40 }, (_, index) =>
        services[index % 2].execute(request, handler),
      ),
    );

    expect(handler).toHaveBeenCalledTimes(1);
    const rejected = results.filter((item) => item.status === "rejected");
    expect(results.length - rejected.length).toBeGreaterThanOrEqual(1);
    expect(rejected.every((item) => statusOf(item.reason) === 409)).toBe(true);

    await expect(services[1].execute(request, handler)).resolves.toEqual({
      requestId: "env-1",
    });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("lets exactly one of many retries run after a failure", async () => {
    const request = operation();
    await expect(
      services[0].execute(request, () => Promise.reject(new Error("boom"))),
    ).rejects.toThrow("boom");

    const handler = jest.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
      return "done";
    });
    await Promise.allSettled(
      Array.from({ length: 20 }, (_, index) =>
        services[index % 2].execute(request, handler),
      ),
    );

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("refuses the same key with another payload", async () => {
    const request = operation();
    await services[0].execute(request, () => Promise.resolve("done"));

    const reason: unknown = await services[1]
      .execute({ ...request, payload: { idContracts: "c-2" } }, jest.fn())
      .catch((error: unknown) => error);
    expect(statusOf(reason)).toBe(422);
  });

  it("takes over a crashed execution and ignores its late answer", async () => {
    const request = operation();
    const store = new IdempotencyKeyStoreService(instances[0]);
    const identity = {
      userId,
      scope: request.scope,
      key: request.key,
      fingerprint: "f",
    };

    const crashed = await store.claim(identity);
    expect(crashed).not.toBeNull();
    expect(await store.claim(identity)).toBeNull();

    await instances[0].query(
      `UPDATE tb_idempotency_keys SET locked_until = now() - interval '1 second' WHERE idempotency_key = $1`,
      [request.key],
    );

    const successor = await store.claim(identity);
    expect(successor).not.toBeNull();
    expect(await store.complete(crashed!, "late")).toBe(false);
    expect(await store.complete(successor!, "fresh")).toBe(true);
    expect((await store.find(identity))?.response).toBe("fresh");
  });

  it("treats an expired key as a new one", async () => {
    const request = operation();
    const handler = jest.fn().mockResolvedValue("done");
    await services[0].execute(request, handler);
    await instances[0].query(
      `UPDATE tb_idempotency_keys SET expires_at = now() - interval '1 second' WHERE idempotency_key = $1`,
      [request.key],
    );

    await services[0].execute(
      { ...request, payload: { idContracts: "c-2" } },
      handler,
    );
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it("keeps handlers without a result replayable", async () => {
    const request = operation();
    const handler = jest.fn().mockResolvedValue(undefined);

    await services[0].execute(request, handler);
    await expect(services[1].execute(request, handler)).resolves.toBeNull();
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
