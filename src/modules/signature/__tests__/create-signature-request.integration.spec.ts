import { randomUUID } from "crypto";
import { join } from "path";
import { DataSource } from "typeorm";
import { CreateSignatureRequestsTable20261202100000 } from "../../../database/migrations/20261202100000-CreateSignatureRequestsTable";
import { SignatureEntity } from "../entities/signature.entity";
import { SignatureStatus } from "../enums/signature-status.enum";
import { CancelEnvelopesService } from "../services/cancel-envelopes.service";
import { CancelSignatureRequestService } from "../services/cancel-signature-request.service";
import { SignatureCancellationStoreService } from "../services/signature-cancellation-store.service";
import { CreateSignatureRequestService } from "../services/create-signature-request.service";
import { SignatureRequestStoreService } from "../services/signature-request-store.service";
import { FakeSignatureProvider } from "./fake-signature.provider";

function makeCancel(provider: FakeSignatureProvider, instance: DataSource) {
  const store = new SignatureCancellationStoreService(instance);
  return new CancelSignatureRequestService(
    instance,
    store,
    new CancelEnvelopesService(provider, store),
  );
}

/** Runs against a throwaway PostgreSQL (TEST_DATABASE_URL); skipped otherwise. */
const url = process.env.TEST_DATABASE_URL;

(url ? describe : describe.skip)("Signature request (PostgreSQL)", () => {
  jest.setTimeout(60000);

  const schema = `signature_test_${Date.now()}`;
  const instances: DataSource[] = [];
  let provider: FakeSignatureProvider;
  let services: CreateSignatureRequestService[];
  let idContracts: string;

  const input = () => ({
    documentName: "contract.pdf",
    documentBase64: "YQ==",
    externalReference: idContracts,
    signers: [
      { name: "Client", email: "client@example.com", identifier: "1" },
      { name: "Company", email: "company@example.com", identifier: "2" },
    ],
  });
  const send = (instance = 0, hash = "hash-1") =>
    services[instance].execute(input(), hash);
  const signatures = () =>
    instances[0].getRepository(SignatureEntity).find({
      where: { idContracts },
      order: { createdAt: "ASC", signerIndex: "ASC" },
    });
  const requests = (): Promise<Array<{ step: string; is_active: boolean }>> =>
    instances[0].query(
      `SELECT step, is_active, locked_until FROM tb_signature_requests WHERE idtb_contracts = $1 ORDER BY created_at`,
      [idContracts],
    );
  const statusOf = (reason: unknown) =>
    (reason as { getStatus?: () => number }).getStatus?.();

  beforeAll(async () => {
    const admin = await new DataSource({ type: "postgres", url }).initialize();
    await admin.query(
      `CREATE EXTENSION IF NOT EXISTS "uuid-ossp" SCHEMA public`,
    );
    await admin.query(`CREATE SCHEMA ${schema}`);
    await admin.destroy();

    for (let index = 0; index < 2; index += 1) {
      instances.push(
        await new DataSource({
          type: "postgres",
          url,
          schema,
          entities: [join(__dirname, "../../**/*.entity.ts")],
          extra: { options: `-c search_path=${schema},public`, max: 20 },
        }).initialize(),
      );
    }
    await instances[0].synchronize();

    // Back to the previous schema, so the migration itself is what is tested.
    const runner = instances[0].createQueryRunner();
    const migration = new CreateSignatureRequestsTable20261202100000();
    await migration.down(runner);
    await migration.up(runner);
    await migration.up(runner);
    await runner.release();
    await instances[0].query(
      `ALTER TABLE tb_contracts DISABLE TRIGGER ALL; SET session_replication_role = replica`,
    );
  });

  afterAll(async () => {
    await instances[0]?.query(`DROP SCHEMA ${schema} CASCADE`);
    await Promise.all(instances.map((instance) => instance.destroy()));
  });

  beforeEach(async () => {
    idContracts = randomUUID();
    await instances[0].query(
      `INSERT INTO tb_contracts (idtb_contracts, idtb_users, idtb_budgets, budget_number, contract_number, issue_date) VALUES ($1, $2, $3, 'B', $4, now())`,
      [idContracts, randomUUID(), randomUUID(), idContracts],
    );
    provider = new FakeSignatureProvider();
    services = instances.map(
      (instance) =>
        new CreateSignatureRequestService(
          provider,
          instance.getRepository(SignatureEntity),
          new SignatureRequestStoreService(instance),
        ),
    );
  });

  it("sends once for 20 simultaneous requests on two instances", async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, (_, index) => send(index % 2)),
    );

    expect(provider.emails).toBe(1);
    expect(provider.uploads).toBe(1);
    const rejected = results.filter((item) => item.status === "rejected");
    expect(rejected.every((item) => statusOf(item.reason) === 409)).toBe(true);
    expect(await signatures()).toHaveLength(2);
    expect((await send(1)).requestId).toBe("doc-1");
    expect(provider.emails).toBe(1);
  });

  it.each([
    "signers:before",
    "signers:after",
    "upload:before",
    "assignment:before",
    "assignment:after",
  ])("continues after a failure at %s with a single e-mail", async (point) => {
    provider.failOnceAt(point);

    await expect(send()).rejects.toThrow();
    const result = await send(1);

    expect(provider.emails).toBe(1);
    expect(provider.uploads).toBe(1);
    expect(result.signatureUrl).toBe("http://sign/client@example.com");
    expect(await signatures()).toHaveLength(2);
  });

  it("an upload whose answer was lost leaves a document nobody was sent", async () => {
    provider.failOnceAt("upload:after");

    await expect(send()).rejects.toThrow();
    await send();

    expect(provider.uploads).toBe(2);
    expect(provider.emails).toBe(1);
  });

  it("continues when the database fails after the e-mail went out", async () => {
    const store = new SignatureRequestStoreService(instances[0]);
    jest.spyOn(store, "complete").mockRejectedValueOnce(new Error("db down"));
    const service = new CreateSignatureRequestService(
      provider,
      instances[0].getRepository(SignatureEntity),
      store,
    );

    await expect(service.execute(input(), "hash-1")).rejects.toThrow("db down");
    expect(await signatures()).toHaveLength(0);
    await service.execute(input(), "hash-1");

    expect(provider.emails).toBe(1);
    expect(await signatures()).toHaveLength(2);
    expect((await requests())[0].step).toBe("COMPLETED");
  });

  it("uploads again when the unfinished document no longer exists", async () => {
    provider.failOnceAt("assignment:before");
    await expect(send()).rejects.toThrow();
    provider.documents.clear();

    expect((await send()).requestId).toBe("doc-2");
    expect(provider.emails).toBe(1);
  });

  it("drops the unfinished document when the contract changed", async () => {
    provider.failOnceAt("assignment:after");
    await expect(send(0, "hash-1")).rejects.toThrow();

    expect((await send(0, "hash-2")).requestId).toBe("doc-2");
    expect([...provider.documents.keys()]).toEqual(["doc-2"]);
    expect((await requests()).map((item) => item.is_active)).toEqual([
      false,
      true,
    ]);
  });

  it("does not send the new version while the old one cannot be removed", async () => {
    provider.failOnceAt("assignment:after");
    await expect(send(0, "hash-1")).rejects.toThrow();
    provider.failOnceAt("cancel:before");

    await expect(send(0, "hash-2")).rejects.toThrow();
    expect(provider.emails).toBe(1);

    await send(0, "hash-2");
    expect([...provider.documents.keys()]).toEqual(["doc-2"]);
  });

  it.each([
    SignatureStatus.REJECTED,
    SignatureStatus.CANCELLED,
    SignatureStatus.EXPIRED,
  ])("opens a new request after one that ended as %s", async (status) => {
    await send();
    await instances[0]
      .getRepository(SignatureEntity)
      .update({ idContracts, signerIndex: 0 }, { status });

    expect((await send()).requestId).toBe("doc-2");
    expect(await signatures()).toHaveLength(4);
    expect((await requests()).filter((item) => item.is_active)).toHaveLength(1);
  });

  it("takes over a request whose execution crashed", async () => {
    const store = new SignatureRequestStoreService(instances[0]);
    const crashed = await store.claim(idContracts, "hash-1");
    expect(statusOf(await send().catch((e: unknown) => e))).toBe(409);

    await instances[0].query(
      `UPDATE tb_signature_requests SET locked_until = now() - interval '1 second' WHERE idtb_contracts = $1`,
      [idContracts],
    );
    await send(1);

    expect(
      statusOf(
        await store.saveDocument(crashed!, "late").catch((e: unknown) => e),
      ),
    ).toBe(409);
    expect((await signatures())[0].envelopeId).toBe("doc-1");
  });

  it("keeps what the webhook recorded when the save is repeated", async () => {
    await send();
    await instances[0]
      .getRepository(SignatureEntity)
      .update(
        { idContracts, signerIndex: 0 },
        { status: SignatureStatus.SIGNED },
      );
    await instances[0].query(
      `UPDATE tb_signature_requests SET step = 'DOCUMENT_UPLOADED' WHERE idtb_contracts = $1`,
      [idContracts],
    );

    await send();

    const rows = await signatures();
    expect(rows).toHaveLength(2);
    expect(rows[0].status).toBe(SignatureStatus.SIGNED);
    expect(provider.emails).toBe(1);
  });

  it("links each url to its signer whatever the order they come in", async () => {
    provider.reverseUrls = true;
    await send();

    expect((await signatures()).map((item) => item.signatureUrl)).toEqual([
      "http://sign/client@example.com",
      "http://sign/company@example.com",
    ]);
  });

  it("reuses an envelope sent before requests were tracked", async () => {
    await instances[0].getRepository(SignatureEntity).insert({
      idContracts,
      provider: "assinafy",
      envelopeId: "legacy",
      status: SignatureStatus.PENDING,
      signerIndex: 0,
    });

    expect((await send()).requestId).toBe("legacy");
    expect(provider.emails).toBe(0);
  });

  it("cancels every pending signature and frees the contract", async () => {
    await send();
    await instances[0]
      .getRepository(SignatureEntity)
      .update(
        { idContracts, signerIndex: 1 },
        { status: SignatureStatus.SIGNED },
      );

    const cancel = makeCancel(provider, instances[0]);
    await cancel.execute("doc-1");
    await cancel.execute("doc-1");

    expect((await signatures()).map((item) => item.status)).toEqual([
      SignatureStatus.CANCELLED,
      SignatureStatus.SIGNED,
    ]);
    expect((await send()).requestId).toBe("doc-2");
  });
});
