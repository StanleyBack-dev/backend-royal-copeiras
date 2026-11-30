import { randomUUID } from "crypto";
import { join } from "path";
import { DataSource } from "typeorm";
import { CreateSignatureCancellationsTable20261204100000 } from "../../../database/migrations/20261204100000-CreateSignatureCancellationsTable";
import { AuthorizationService } from "../../auth/services/authorization.service";
import { ContractsEntity } from "../../contracts/entities/contracts.entity";
import { ContractStatus } from "../../contracts/enums/contract-status.enum";
import { CloseContractWithoutSignatureService } from "../../contracts/services/pdf/close-contract-without-signature.service";
import { UpdateContractsService } from "../../contracts/services/update/update-contracts.service";
import { IdempotencyKeyStoreService } from "../../idempotency/services/idempotency-key-store.service";
import { CleanupService } from "../../maintenance/services/cleanup.service";
import { SignatureEntity } from "../entities/signature.entity";
import { SignatureStatus } from "../enums/signature-status.enum";
import { ActivateSignedContractService } from "../services/activate-signed-contract.service";
import { ApplySignatureEventService } from "../services/apply-signature-event.service";
import { CancelEnvelopesService } from "../services/cancel-envelopes.service";
import { CancelSignatureRequestService } from "../services/cancel-signature-request.service";
import { CreateSignatureRequestService } from "../services/create-signature-request.service";
import { ProcessSignatureWebhookService } from "../services/process-signature-webhook.service";
import { ReceiveSignatureWebhookService } from "../services/receive-signature-webhook.service";
import { ReconcileEnvelopeService } from "../services/reconcile-envelope.service";
import { ReconcileEnvelopesService } from "../services/reconcile-envelopes.service";
import { ReprocessWebhookEventsService } from "../services/reprocess-webhook-events.service";
import { ResolveAbandonedRequestsService } from "../services/resolve-abandoned-requests.service";
import { SignatureCancellationStoreService } from "../services/signature-cancellation-store.service";
import { SignatureMaintenanceService } from "../services/signature-maintenance.service";
import { SignatureRequestStoreService } from "../services/signature-request-store.service";
import { SignatureWebhookInboxService } from "../services/signature-webhook-inbox.service";
import { FakeSignatureProvider } from "./fake-signature.provider";

/** Runs against a throwaway PostgreSQL (TEST_DATABASE_URL); skipped otherwise. */
const url = process.env.TEST_DATABASE_URL;

(url ? describe : describe.skip)("Signature maintenance (PostgreSQL)", () => {
  jest.setTimeout(60000);

  const schema = `maintenance_test_${Date.now()}`;
  const authorization = {
    assertPermissionForUserId: jest.fn(),
  } as unknown as AuthorizationService;
  let db: DataSource;
  let provider: FakeSignatureProvider;
  let activate: jest.Mock;
  let idContracts: string;
  let envelopeId: string;
  let app: ReturnType<typeof build>;

  const build = () => {
    const activation = {
      execute: activate,
    } as unknown as ActivateSignedContractService;
    const applier = new ApplySignatureEventService(activation);
    const inbox = new SignatureWebhookInboxService(db);
    const processor = new ProcessSignatureWebhookService(db, inbox, applier);
    const cancellations = new SignatureCancellationStoreService(db);
    const envelopes = new CancelEnvelopesService(provider, cancellations);
    const reconciler = new ReconcileEnvelopeService(provider, db, applier);
    const requests = new SignatureRequestStoreService(db);
    const maintenance = new SignatureMaintenanceService(
      envelopes,
      new ResolveAbandonedRequestsService(
        provider,
        db,
        requests,
        envelopes,
        reconciler,
      ),
      new ReprocessWebhookEventsService(inbox, processor),
      new ReconcileEnvelopesService(db, reconciler),
      inbox,
    );
    return {
      requests,
      envelopes,
      maintenance,
      receiver: new ReceiveSignatureWebhookService(inbox, processor),
      cancel: new CancelSignatureRequestService(db, cancellations, envelopes),
      create: new CreateSignatureRequestService(
        provider,
        db.getRepository(SignatureEntity),
        requests,
      ),
      update: new UpdateContractsService(
        db.getRepository(ContractsEntity),
        authorization,
        envelopes,
      ),
      close: new CloseContractWithoutSignatureService(
        authorization,
        activation,
        envelopes,
        db,
      ),
      cleanup: new CleanupService(
        new IdempotencyKeyStoreService(db),
        maintenance,
      ),
    };
  };

  const seedContract = async (status = ContractStatus.PENDING_SIGNATURE) => {
    const id = randomUUID();
    await db.query(
      `INSERT INTO tb_contracts (idtb_contracts, idtb_users, idtb_budgets, budget_number, contract_number, issue_date, status) VALUES ($1, $2, $3, 'B', $4, now(), $5)`,
      [id, randomUUID(), randomUUID(), id, status],
    );
    return id;
  };

  /** An envelope sent long ago, with both signers still pending. */
  const seedEnvelope = async (id = idContracts, withRequest = true) => {
    const envelope = `doc-${randomUUID()}`;
    const idRequests = withRequest ? randomUUID() : null;
    if (idRequests) {
      await db.query(
        `INSERT INTO tb_signature_requests (idtb_signature_requests, idtb_contracts, provider, content_hash, step, envelope_id) VALUES ($1, $2, 'assinafy', 'h', 'COMPLETED', $3)`,
        [idRequests, id, envelope],
      );
    }
    for (const index of [0, 1]) {
      await db.query(
        `INSERT INTO tb_signatures (idtb_contracts, idtb_signature_requests, provider, envelope_id, status, signer_index, provider_signer_id, created_at) VALUES ($1, $2, 'assinafy', $3, 'PENDING', $4, $5, now() - interval '1 day')`,
        [id, idRequests, envelope, index, `signer-${index}`],
      );
    }
    return envelope;
  };

  const document = (status: string, completed: number[] = []) => ({
    id: envelopeId,
    status,
    updated_at: "2026-12-01T10:00:00Z",
    assignment: {
      id: "assignment",
      items: [0, 1].map((index) => ({
        signer: { id: `signer-${index}` },
        completed: completed.includes(index),
      })),
    },
  });
  const contractStatus = async (id = idContracts) =>
    (
      await db
        .getRepository(ContractsEntity)
        .findOneByOrFail({ idContracts: id })
    ).status;
  const signatures = async () =>
    (
      await db.getRepository(SignatureEntity).find({
        where: { idContracts },
        order: { signerIndex: "ASC" },
      })
    ).map((item) => item.status);
  const cancellation = async (id = envelopeId) =>
    (
      await db.query(
        `SELECT status, attempts FROM tb_signature_cancellations WHERE envelope_id = $1`,
        [id],
      )
    )[0] as { status: string; attempts: number } | undefined;
  const makeDue = () =>
    db.query(
      `UPDATE tb_signature_cancellations SET next_attempt_at = now() - interval '1 minute'`,
    );
  const everyoneSigns = () =>
    app.receiver.execute(
      {
        id: 1,
        event: "document_ready",
        object: document("certificated", [0, 1]),
      },
      randomUUID(),
    );

  beforeAll(async () => {
    const admin = await new DataSource({ type: "postgres", url }).initialize();
    await admin.query(
      `CREATE EXTENSION IF NOT EXISTS "uuid-ossp" SCHEMA public`,
    );
    await admin.query(`CREATE SCHEMA ${schema}`);
    await admin.destroy();
    db = await new DataSource({
      type: "postgres",
      url,
      schema,
      entities: [join(__dirname, "../../**/*.entity.ts")],
      extra: {
        options: `-c search_path=${schema},public`,
        max: 20,
        statement_timeout: 15000,
      },
    }).initialize();
    await db.synchronize();

    const runner = db.createQueryRunner();
    const migration = new CreateSignatureCancellationsTable20261204100000();
    await migration.down(runner);
    await migration.up(runner);
    await migration.up(runner);
    await runner.release();
    for (const table of [
      "tb_contracts",
      "tb_signatures",
      "tb_signature_requests",
      "tb_idempotency_keys",
    ]) {
      await db.query(`ALTER TABLE ${table} DISABLE TRIGGER ALL`);
    }
  });

  afterAll(async () => {
    await db?.query(`DROP SCHEMA ${schema} CASCADE`);
    await db?.destroy();
  });

  beforeEach(async () => {
    for (const table of [
      "tb_signature_cancellations",
      "tb_signature_webhook_events",
      "tb_signatures",
      "tb_signature_requests",
      "tb_idempotency_keys",
      "tb_contracts",
    ]) {
      await db.query(`DELETE FROM ${table}`);
    }
    provider = new FakeSignatureProvider();
    activate = jest.fn();
    app = build();
    idContracts = await seedContract();
    envelopeId = await seedEnvelope();
  });

  describe("envelopes the provider never told about", () => {
    it("signs and activates the contract", async () => {
      provider.states.set(envelopeId, document("certificated", [0, 1]));

      const report = await app.maintenance.reconcile();

      expect(report.envelopes).toEqual({ done: 1, failed: 0, gaveUp: 0 });
      expect(await contractStatus()).toBe(ContractStatus.SIGNED);
      expect(await signatures()).toEqual(["SIGNED", "SIGNED"]);
      expect(activate).toHaveBeenCalledTimes(1);
    });

    it.each([
      ["rejected_by_signer", ContractStatus.REJECTED],
      ["rejected_by_user", ContractStatus.CANCELED],
      ["expired", ContractStatus.EXPIRED],
    ])("records %s", async (status, expected) => {
      provider.states.set(envelopeId, document(status));
      await app.maintenance.reconcile();
      expect(await contractStatus()).toBe(expected);
      expect(activate).not.toHaveBeenCalled();
    });

    it("records who signed while somebody is still missing", async () => {
      provider.states.set(envelopeId, document("pending_signature", [1]));
      await app.maintenance.reconcile();
      expect(await signatures()).toEqual(["PENDING", "SIGNED"]);
      expect(await contractStatus()).toBe(ContractStatus.PENDING_SIGNATURE);
    });

    it("changes nothing when the provider does not find the document", async () => {
      await app.maintenance.reconcile();
      expect(provider.lookups).toEqual([envelopeId]);
      expect(await signatures()).toEqual(["PENDING", "PENDING"]);
      expect(await contractStatus()).toBe(ContractStatus.PENDING_SIGNATURE);
    });

    it("activates once when it meets the webhook", async () => {
      provider.states.set(envelopeId, document("certificated", [0, 1]));
      await Promise.all([
        app.maintenance.reconcile(),
        everyoneSigns(),
        app.maintenance.reconcile(),
        everyoneSigns(),
      ]);
      expect(activate).toHaveBeenCalledTimes(1);
      expect(await contractStatus()).toBe(ContractStatus.SIGNED);
    });

    it("finishes a contract left behind with every signature saved", async () => {
      await db.query(`UPDATE tb_signatures SET status = 'SIGNED'`);
      provider.states.set(envelopeId, document("pending_signature"));
      await app.maintenance.reconcile();
      // What is saved here is not enough: the provider does not confirm it.
      expect(await contractStatus()).toBe(ContractStatus.PENDING_SIGNATURE);

      await db.query(`UPDATE tb_signatures SET reconciled_at = NULL`);
      provider.states.set(envelopeId, document("certificated", [0, 1]));
      await app.maintenance.reconcile();
      expect(await contractStatus()).toBe(ContractStatus.SIGNED);
      expect(activate).toHaveBeenCalledTimes(1);
    });

    it("asks about each envelope at most once per interval", async () => {
      provider.states.set(envelopeId, document("pending_signature"));
      await app.maintenance.reconcile();
      await app.maintenance.reconcile();
      expect(provider.lookups).toHaveLength(1);

      await db.query(
        `UPDATE tb_signatures SET reconciled_at = now() - interval '61 minutes'`,
      );
      await app.maintenance.reconcile();
      expect(provider.lookups).toHaveLength(2);
    });

    it("leaves recent, finished and replaced envelopes alone", async () => {
      await db.query(`UPDATE tb_signatures SET created_at = now()`);
      const finished = await seedContract(ContractStatus.SIGNED);
      await seedEnvelope(finished);
      const resent = await seedContract();
      await seedEnvelope(resent, false);
      const current = await seedEnvelope(resent);
      await db.query(
        `UPDATE tb_signatures SET created_at = now() - interval '2 hours' WHERE envelope_id = $1`,
        [current],
      );

      await app.maintenance.reconcile();
      expect(provider.lookups).toEqual([current]);
    });

    it("stops insisting while the provider is down and resumes later", async () => {
      for (let index = 0; index < 9; index += 1) {
        await seedEnvelope(await seedContract());
      }
      const lookup = jest
        .spyOn(provider, "findDocumentState")
        .mockRejectedValue(new Error("down"));

      const report = await app.maintenance.reconcile();
      expect(report.envelopes).toEqual({ done: 0, failed: 3, gaveUp: 0 });
      expect(lookup).toHaveBeenCalledTimes(3);

      lookup.mockRestore();
      const next = await app.maintenance.reconcile();
      expect(next.envelopes.done).toBe(7);
    });

    it("does not roll back other envelopes when one fails", async () => {
      const other = await seedEnvelope(await seedContract());
      provider.states.set(envelopeId, document("certificated", [0, 1]));
      provider.states.set(other, { ...document("expired"), id: other });
      activate.mockRejectedValueOnce(new Error("activation"));

      const report = await app.maintenance.reconcile();
      expect(report.envelopes).toEqual({ done: 1, failed: 1, gaveUp: 0 });
      expect(await contractStatus()).toBe(ContractStatus.PENDING_SIGNATURE);
      expect(await signatures()).toEqual(["PENDING", "PENDING"]);
    });
  });

  describe("cancellation", () => {
    it.each([
      ContractStatus.CANCELED,
      ContractStatus.DRAFT,
      ContractStatus.REJECTED,
      ContractStatus.EXPIRED,
    ])("goes along with a contract that becomes %s", async (status) => {
      await app.update.execute("user", { idContracts, status });

      expect(provider.cancelled).toEqual([envelopeId]);
      expect(await cancellation()).toEqual({ status: "DONE", attempts: 1 });
      expect(await signatures()).toEqual(["CANCELLED", "CANCELLED"]);
    });

    it("goes along with closing without signature", async () => {
      await app.close.execute("user", { idContracts });
      expect(provider.cancelled).toEqual([envelopeId]);
      expect(await contractStatus()).toBe(
        ContractStatus.CLOSED_WITHOUT_SIGNATURE,
      );
    });

    it("leaves the envelope alone in other edits", async () => {
      await app.update.execute("user", {
        idContracts,
        status: ContractStatus.GENERATED,
      });
      await app.update.execute("user", { idContracts, sentVia: "whatsapp" });
      expect(provider.cancelled).toEqual([]);
      expect(await cancellation()).toBeUndefined();
    });

    it("is not lost when the provider is down: the routine finishes it", async () => {
      provider.failOnceAt("cancel:before");
      await app.update.execute("user", {
        idContracts,
        status: ContractStatus.CANCELED,
      });
      expect(await contractStatus()).toBe(ContractStatus.CANCELED);
      expect(await cancellation()).toEqual({ status: "PENDING", attempts: 1 });

      // Not due yet.
      await app.maintenance.reconcile();
      expect(provider.cancelled).toEqual([]);

      await makeDue();
      const report = await app.maintenance.reconcile();
      expect(report.cancellations.done).toBe(1);
      expect(await cancellation()).toEqual({ status: "DONE", attempts: 2 });
    });

    it("is not lost when its answer is, nor when the process dies", async () => {
      provider.failOnceAt("cancel:after");
      await app.update.execute("user", {
        idContracts,
        status: ContractStatus.CANCELED,
      });
      const other = await seedContract();
      const otherEnvelope = await seedEnvelope(other);
      jest.spyOn(app.envelopes, "attemptAll").mockResolvedValue();
      await app.update.execute("user", {
        idContracts: other,
        status: ContractStatus.CANCELED,
      });
      expect((await cancellation(otherEnvelope))?.attempts).toBe(0);

      await makeDue();
      await app.maintenance.reconcile();
      expect((await cancellation())?.status).toBe("DONE");
      expect((await cancellation(otherEnvelope))?.status).toBe("DONE");
    });

    it("is not saved when the contract is not", async () => {
      const insert = jest
        .spyOn(SignatureCancellationStoreService.prototype as never, "insert")
        .mockRejectedValueOnce(new Error("db down") as never);
      await expect(
        app.update.execute("user", {
          idContracts,
          status: ContractStatus.CANCELED,
        }),
      ).rejects.toThrow("db down");
      insert.mockRestore();

      expect(await contractStatus()).toBe(ContractStatus.PENDING_SIGNATURE);
      const [{ is_active }] = await db.query(
        `SELECT is_active FROM tb_signature_requests`,
      );
      expect(is_active).toBe(true);
    });

    it("is undone with the transaction it belongs to", async () => {
      await expect(
        db.transaction(async (manager) => {
          await app.envelopes.scheduleForContract(manager, idContracts);
          throw new Error("later failure");
        }),
      ).rejects.toThrow("later failure");
      expect(await cancellation()).toBeUndefined();
    });

    it("is done once by simultaneous routines", async () => {
      provider.failOnceAt("cancel:before");
      await app.update.execute("user", {
        idContracts,
        status: ContractStatus.CANCELED,
      });
      await makeDue();
      await Promise.all(
        Array.from({ length: 8 }, () => app.maintenance.reconcile()),
      );
      expect(provider.cancelled).toEqual([envelopeId]);
    });

    it("gives up after the last attempt and says so once", async () => {
      jest.spyOn(provider, "cancelRequest").mockRejectedValue(new Error("no"));
      await app.update.execute("user", {
        idContracts,
        status: ContractStatus.CANCELED,
      });
      await db.query(`UPDATE tb_signature_cancellations SET attempts = 19`);
      await makeDue();

      expect((await app.maintenance.reconcile()).cancellations.gaveUp).toBe(1);
      await makeDue();
      expect((await app.maintenance.reconcile()).cancellations).toEqual({
        done: 0,
        failed: 0,
        gaveUp: 0,
      });
    });

    it("keeps the old content from signing a contract reopened and changed", async () => {
      jest
        .spyOn(provider, "cancelRequest")
        .mockRejectedValue(new Error("down"));
      await app.update.execute("user", {
        idContracts,
        status: ContractStatus.DRAFT,
      });
      await app.update.execute("user", { idContracts, body: "new terms" });
      await app.update.execute("user", {
        idContracts,
        status: ContractStatus.PENDING_SIGNATURE,
      });

      await everyoneSigns();

      expect(await contractStatus()).toBe(ContractStatus.PENDING_SIGNATURE);
      expect(activate).not.toHaveBeenCalled();
    });

    it.each([true, false])(
      "a contract reopened is sent again in a new envelope (tracked: %s)",
      async (tracked) => {
        idContracts = await seedContract();
        envelopeId = await seedEnvelope(idContracts, tracked);
        provider.failOnceAt("cancel:before");
        await app.update.execute("user", {
          idContracts,
          status: ContractStatus.DRAFT,
        });

        const result = await app.create.execute(
          {
            documentName: "c.pdf",
            documentBase64: "JVBERi0=",
            externalReference: idContracts,
            signers: [{ name: "C", email: "c@example.com" }],
          },
          "hash-2",
        );
        expect(result.requestId).toBe("doc-1");
        expect(provider.emails).toBe(1);
      },
    );

    it("asked by a user tells when it is only scheduled", async () => {
      provider.failOnceAt("cancel:before");
      expect(await app.cancel.execute(envelopeId)).toBe("scheduled");
      await makeDue();
      await app.maintenance.reconcile();
      expect(await signatures()).toEqual(["CANCELLED", "CANCELLED"]);
      expect(await contractStatus()).toBe(ContractStatus.PENDING_SIGNATURE);
    });

    it("of a signed document is refused, and the signature still counts", async () => {
      provider.signedDocuments.add(envelopeId);
      await expect(app.cancel.execute(envelopeId)).rejects.toMatchObject({
        status: 409,
      });

      await everyoneSigns();
      expect(await contractStatus()).toBe(ContractStatus.SIGNED);
      const [{ is_active }] = await db.query(
        `SELECT is_active FROM tb_signature_requests`,
      );
      expect(is_active).toBe(true);
    });

    it("of a user does not undo the one of the contract", async () => {
      provider.signedDocuments.add(envelopeId);
      await app.update.execute("user", {
        idContracts,
        status: ContractStatus.DRAFT,
      });
      expect((await cancellation())?.status).toBe("FAILED");

      await expect(app.cancel.execute(envelopeId)).rejects.toMatchObject({
        status: 409,
      });
      expect((await cancellation())?.status).toBe("FAILED");
      const [{ is_active }] = await db.query(
        `SELECT is_active FROM tb_signature_requests`,
      );
      expect(is_active).toBe(false);
    });

    it("stops a send still in progress, leaving nothing to sign", async () => {
      idContracts = await seedContract(ContractStatus.GENERATED);
      const assign = provider.createAssignment.bind(provider);
      jest
        .spyOn(provider, "createAssignment")
        .mockImplementation(async (id, signers) => {
          const result = await assign(id, signers);
          await app.update.execute("user", {
            idContracts,
            status: ContractStatus.CANCELED,
          });
          return result;
        });

      await expect(
        app.create.execute(
          {
            documentName: "c.pdf",
            documentBase64: "JVBERi0=",
            externalReference: idContracts,
            signers: [{ name: "C", email: "c@example.com" }],
          },
          "hash",
        ),
      ).rejects.toMatchObject({ status: 409 });
      expect(provider.documents.size).toBe(0);
      expect(await signatures()).toEqual([]);
    });
  });

  it("does not deadlock a send that ends with a contract being cancelled", async () => {
    idContracts = await seedContract(ContractStatus.GENERATED);
    const claimed = await app.requests.claim(idContracts, "h");
    const request = await app.requests.saveDocument(claimed!, "doc-lock");
    const runner = db.createQueryRunner();
    await runner.startTransaction();
    await runner.query(
      `SELECT 1 FROM tb_contracts WHERE idtb_contracts = $1 FOR UPDATE`,
      [idContracts],
    );
    const sending = Promise.allSettled([
      app.requests.complete(request, [
        { idContracts, envelopeId: "doc-lock", provider: "a", signerIndex: 0 },
      ]),
    ]);
    await new Promise((resolve) => setTimeout(resolve, 300));
    // With the request locked by the send, this would wait for it forever.
    await runner.query(`SET LOCAL lock_timeout = '2s'`);
    await app.envelopes.scheduleForContract(runner.manager, idContracts);
    await runner.commitTransaction();
    await runner.release();

    expect((await sending)[0]).toMatchObject({
      status: "rejected",
      reason: { status: 409 },
    });
    expect((await cancellation("doc-lock"))?.status).toBe("PENDING");
  });

  describe("webhook events left unfinished", () => {
    const fail = async () => {
      provider.states.clear();
      activate.mockRejectedValueOnce(new Error("activation"));
      await expect(everyoneSigns()).rejects.toThrow("activation");
    };
    const age = (attempts = 1) =>
      db.query(
        `UPDATE tb_signature_webhook_events SET updated_at = now() - interval '5 hours', attempts = $1`,
        [attempts],
      );

    it("are processed again, once, by simultaneous routines", async () => {
      await fail();
      await age();
      await Promise.all(
        Array.from({ length: 8 }, () => app.maintenance.reconcile()),
      );
      expect(activate).toHaveBeenCalledTimes(2);
      expect(await contractStatus()).toBe(ContractStatus.SIGNED);
    });

    it("include the ones whose processing crashed", async () => {
      await fail();
      await age();
      await db.query(
        `UPDATE tb_signature_webhook_events SET status = 'RECEIVED'`,
      );
      expect((await app.maintenance.reconcile()).webhookEvents.done).toBe(1);
    });

    it("wait before being repeated", async () => {
      await fail();
      expect((await app.maintenance.reconcile()).webhookEvents.done).toBe(0);
    });

    it("are given up after the last attempt, and it is told once", async () => {
      await fail();
      await age(19);
      activate.mockRejectedValue(new Error("activation"));
      expect((await app.maintenance.reconcile()).webhookEvents.gaveUp).toBe(1);
      await age(20);
      expect((await app.maintenance.reconcile()).webhookEvents).toEqual({
        done: 0,
        failed: 0,
        gaveUp: 0,
      });
    });
  });

  describe("sends abandoned half way", () => {
    const input = () => ({
      documentName: "c.pdf",
      documentBase64: "JVBERi0=",
      externalReference: idContracts,
      signers: [
        { name: "C", email: "client@example.com" },
        { name: "R", email: "company@example.com" },
      ],
    });
    const abandon = async (point: string) => {
      idContracts = await seedContract(ContractStatus.GENERATED);
      provider.failOnceAt(point);
      await expect(app.create.execute(input(), "h")).rejects.toThrow();
      envelopeId = "doc-1";
    };
    const age = () =>
      db.query(
        `UPDATE tb_signature_requests SET updated_at = now() - interval '31 minutes'`,
      );

    it("are adopted when the signers were already invited", async () => {
      await abandon("assignment:after");
      await app.maintenance.reconcile();
      expect(await signatures()).toEqual([]);

      await age();
      const report = await app.maintenance.reconcile();

      expect(report.abandonedRequests.done).toBe(1);
      expect(await contractStatus()).toBe(ContractStatus.PENDING_SIGNATURE);
      const saved = await db
        .getRepository(SignatureEntity)
        .find({ where: { idContracts }, order: { signerIndex: "ASC" } });
      expect(saved).toMatchObject([
        {
          signerType: "CLIENT",
          signedByEmail: "client@example.com",
          signatureUrl: "http://sign/client@example.com",
          providerSignerId: "id:client@example.com",
        },
        { signerType: "COMPANY", signedByEmail: "company@example.com" },
      ]);
      expect(provider.emails).toBe(1);
      // And a user sending it again gets that same envelope.
      expect((await app.create.execute(input(), "h")).requestId).toBe("doc-1");
      expect(provider.emails).toBe(1);
    });

    it("are adopted even if everybody has signed since", async () => {
      await abandon("assignment:after");
      await age();
      provider.states.set("doc-1", {
        id: "doc-1",
        status: "certificated",
        assignment: {},
      });
      await app.maintenance.reconcile();
      expect(await contractStatus()).toBe(ContractStatus.SIGNED);
      expect(activate).toHaveBeenCalledTimes(1);
    });

    it("are discarded when nobody was invited", async () => {
      await abandon("assignment:before");
      await age();
      await app.maintenance.reconcile();
      expect(provider.documents.size).toBe(0);
      expect(await contractStatus()).toBe(ContractStatus.GENERATED);

      expect((await app.create.execute(input(), "h")).requestId).toBe("doc-2");
    });

    it("are discarded when the contract no longer stands", async () => {
      await abandon("assignment:after");
      await db.query(
        `UPDATE tb_contracts SET status = 'canceled' WHERE idtb_contracts = $1`,
        [idContracts],
      );
      await age();
      await app.maintenance.reconcile();
      expect(provider.documents.size).toBe(0);
      expect(await signatures()).toEqual([]);
    });

    it("do not block the user when the provider is down", async () => {
      await abandon("assignment:after");
      await age();
      jest
        .spyOn(provider, "findOpenDocument")
        .mockRejectedValueOnce(new Error("down"));
      const report = await app.maintenance.reconcile();
      expect(report.abandonedRequests.failed).toBe(1);
      expect((await app.create.execute(input(), "h")).requestId).toBe("doc-1");
    });

    it("leave alone a send that is still running", async () => {
      await abandon("assignment:after");
      await age();
      await db.query(
        `UPDATE tb_signature_requests SET locked_until = now() + interval '5 minutes', lock_token = $1`,
        [randomUUID()],
      );
      const report = await app.maintenance.reconcile();
      expect(report.abandonedRequests.done).toBe(0);
    });
  });

  it("a document that could not be recorded is removed", async () => {
    idContracts = await seedContract(ContractStatus.GENERATED);
    const upload = provider.uploadDocument.bind(provider);
    jest
      .spyOn(provider, "uploadDocument")
      .mockImplementation(async (...args) => {
        const id = await upload(...args);
        await app.update.execute("user", {
          idContracts,
          status: ContractStatus.CANCELED,
        });
        return id;
      });
    await expect(
      app.create.execute(
        {
          documentName: "c.pdf",
          documentBase64: "JVBERi0=",
          externalReference: idContracts,
          signers: [{ name: "C", email: "c@example.com" }],
        },
        "h",
      ),
    ).rejects.toMatchObject({ status: 409 });
    expect(provider.documents.size).toBe(0);
  });

  it("a broken step does not stop the others", async () => {
    provider.states.set(envelopeId, document("certificated", [0, 1]));
    jest
      .spyOn(SignatureCancellationStoreService.prototype, "claimNext")
      .mockRejectedValueOnce(new Error("db"));
    const report = await app.maintenance.reconcile();
    expect(report.cancellations.failed).toBe(1);
    expect(report.envelopes.done).toBe(1);
  });

  it("removes only what is past its retention", async () => {
    const event = (status: string, days: number) =>
      db.query(
        `INSERT INTO tb_signature_webhook_events (delivery_key, event_name, payload, status, created_at) VALUES ($1, 'e', '{}', $2, now() - make_interval(days => $3))`,
        [randomUUID(), status, days],
      );
    await event("PROCESSED", 29);
    await event("PROCESSED", 31);
    await event("IGNORED", 31);
    await event("FAILED", 31);
    await event("FAILED", 91);
    const key = (status: string, expires: string, locked: string | null) =>
      db.query(
        `INSERT INTO tb_idempotency_keys (idtb_users, scope, idempotency_key, request_fingerprint, status, expires_at, locked_until) VALUES ($1, 's', $5, 'f', $2, now() + $3::interval, now() + $4::interval)`,
        [randomUUID(), status, expires, locked, randomUUID()],
      );
    await key("COMPLETED", "1 hour", null);
    await key("COMPLETED", "-1 hour", null);
    await key("FAILED", "-1 hour", null);
    await key("PROCESSING", "-1 hour", "-1 minute");
    await key("PROCESSING", "-1 hour", "1 minute");

    expect(await app.cleanup.execute()).toEqual({
      idempotencyKeys: 3,
      webhookEvents: 3,
    });
    expect(await signatures()).toEqual([
      SignatureStatus.PENDING,
      SignatureStatus.PENDING,
    ]);
  });
});
