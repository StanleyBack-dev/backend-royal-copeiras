import { randomUUID } from "crypto";
import { join } from "path";
import { DataSource } from "typeorm";
import { CreateSignatureWebhookEventsTable20261203100000 } from "../../../database/migrations/20261203100000-CreateSignatureWebhookEventsTable";
import { AuthorizationService } from "../../auth/services/authorization.service";
import { BudgetsEntity } from "../../budgets/entities/budgets.entity";
import { ContractsEntity } from "../../contracts/entities/contracts.entity";
import { ContractStatus } from "../../contracts/enums/contract-status.enum";
import { CloseContractWithoutSignatureService } from "../../contracts/services/pdf/close-contract-without-signature.service";
import { UpdateContractsValidator } from "../../contracts/validators/update/update-contracts.validator";
import { CustomersEntity } from "../../customers/entities/customers.entity";
import { CreateCustomerFromSignedContractService } from "../../customers/services/internal/create-customer-from-signed-contract.service";
import { EventAssignmentEntity } from "../../events/entities/event-assignment.entity";
import { EventEntity } from "../../events/entities/event.entity";
import { CreateEventFromSignedContractService } from "../../events/services/internal/create-event-from-signed-contract.service";
import { LeadsEntity } from "../../leads/entities/leads.entity";
import { PaymentsEntity } from "../../payments/entities/payments.entity";
import { CreatePaymentsService } from "../../payments/services/create/create-payments.service";
import { SignatureEntity } from "../entities/signature.entity";
import { SignatureStatus } from "../enums/signature-status.enum";
import { ActivateSignedContractService } from "../services/activate-signed-contract.service";
import { CancelEnvelopesService } from "../services/cancel-envelopes.service";
import { CancelSignatureRequestService } from "../services/cancel-signature-request.service";
import { SignatureCancellationStoreService } from "../services/signature-cancellation-store.service";
import { ApplySignatureEventService } from "../services/apply-signature-event.service";
import { ProcessSignatureWebhookService } from "../services/process-signature-webhook.service";
import { ReceiveSignatureWebhookService } from "../services/receive-signature-webhook.service";
import { SignatureWebhookInboxService } from "../services/signature-webhook-inbox.service";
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

interface Seed {
  idContracts: string;
  idBudgets: string;
  envelopeId: string;
  idSignatureRequests: string;
}

(url ? describe : describe.skip)("Signature webhook (PostgreSQL)", () => {
  jest.setTimeout(60000);

  const schema = `webhook_test_${Date.now()}`;
  const instances: DataSource[] = [];
  let receivers: ReceiveSignatureWebhookService[];
  let activations: ActivateSignedContractService[];
  let db: DataSource;
  let contract: Seed;

  /** Fills the required columns the test does not care about. */
  const insert = async (table: string, values: Record<string, unknown>) => {
    const columns: Array<{ name: string; type: string }> = await db.query(
      `SELECT column_name AS name, data_type AS type FROM information_schema.columns
       WHERE table_schema = $1 AND table_name = $2 AND is_nullable = 'NO' AND column_default IS NULL`,
      [schema, table],
    );
    const filler = (type: string): unknown => {
      if (type === "uuid") return randomUUID();
      if (type === "ARRAY") return "{}";
      if (/timestamp|date/.test(type)) return "2026-12-01";
      if (/int|numeric/.test(type)) return 0;
      return randomUUID().slice(0, 20);
    };
    const row: Record<string, unknown> = {};
    columns.forEach(({ name, type }) => (row[name] = filler(type)));
    Object.assign(row, values);
    const names = Object.keys(row);
    await db.query(
      `INSERT INTO ${table} (${names.join(",")}) VALUES (${names.map((_, i) => `$${i + 1}`).join(",")})`,
      Object.values(row),
    );
  };

  const seed = async (document = "12345678901"): Promise<Seed> => {
    const ids = {
      idContracts: randomUUID(),
      idBudgets: randomUUID(),
      envelopeId: `doc-${randomUUID()}`,
      idSignatureRequests: randomUUID(),
    };
    const idLeads = randomUUID();
    await insert("tb_leads", { idtb_leads: idLeads, name: "Lead", document });
    await insert("tb_budgets", {
      idtb_budgets: ids.idBudgets,
      total_amount: 1000,
      advance_percentage: 50,
    });
    await insert("tb_contracts", {
      idtb_contracts: ids.idContracts,
      idtb_budgets: ids.idBudgets,
      idtb_leads: idLeads,
      status: ContractStatus.PENDING_SIGNATURE,
    });
    await insert("tb_signature_requests", {
      idtb_signature_requests: ids.idSignatureRequests,
      idtb_contracts: ids.idContracts,
      envelope_id: ids.envelopeId,
      step: "COMPLETED",
    });
    for (const [index, type] of ["CLIENT", "COMPANY"].entries()) {
      await insert("tb_signatures", {
        idtb_contracts: ids.idContracts,
        idtb_signature_requests: ids.idSignatureRequests,
        envelope_id: ids.envelopeId,
        status: "PENDING",
        signer_index: index,
        signer_type: type,
        provider_signer_id: `signer-${index}`,
        signed_by_email: `${type.toLowerCase()}@example.com`,
      });
    }
    return ids;
  };

  /** Same shape as the provider's documented deliveries. */
  const payload = (
    event: string,
    options: {
      signer?: number;
      completed?: number[];
      status?: string;
      envelopeId?: string;
      id?: number;
    } = {},
  ) => ({
    id: options.id ?? Math.floor(Math.random() * 1e9),
    event,
    origin: { ip: "203.0.113.7", "user-agent": "Mozilla/5.0" },
    created_at: 1790003900,
    subject:
      options.signer === undefined
        ? { id: "account", type: "Account" }
        : { id: `signer-${options.signer}`, type: "Signer" },
    object: {
      id: options.envelopeId ?? contract.envelopeId,
      status: options.status ?? "pending_signature",
      assignment: {
        items: [0, 1].map((index) => ({
          signer: { id: `signer-${index}`, has_accepted_terms: false },
          completed: (options.completed ?? []).includes(index),
        })),
      },
    },
  });
  const deliver = (body: unknown, id: string = randomUUID(), instance = 0) =>
    receivers[instance].execute(body, id);
  const status = async (ids = contract) =>
    (
      await db
        .getRepository(ContractsEntity)
        .findOneByOrFail({ idContracts: ids.idContracts })
    ).status;
  const signatures = async (ids = contract) =>
    (
      await db.getRepository(SignatureEntity).find({
        where: { envelopeId: ids.envelopeId },
        order: { signerIndex: "ASC" },
      })
    ).map((item) => item.status);
  const activated = async (ids = contract) => ({
    events: await db
      .getRepository(EventEntity)
      .countBy({ idContracts: ids.idContracts }),
    payments: await db
      .getRepository(PaymentsEntity)
      .countBy({ idContracts: ids.idContracts }),
  });
  const inbox = (): Promise<Array<{ status: string; attempts: number }>> =>
    db.query(
      `SELECT status, attempts, last_error FROM tb_signature_webhook_events WHERE envelope_id = $1 ORDER BY created_at`,
      [contract.envelopeId],
    );
  const all = [0, 1];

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
          extra: {
            options: `-c search_path=${schema},public`,
            max: 20,
            statement_timeout: 15000,
          },
        }).initialize(),
      );
    }
    db = instances[0];
    await db.synchronize();

    const runner = db.createQueryRunner();
    const migration = new CreateSignatureWebhookEventsTable20261203100000();
    await migration.down(runner);
    await migration.up(runner);
    await migration.up(runner);
    await runner.release();

    const tables: Array<{ name: string }> = await db.query(
      `SELECT table_name AS name FROM information_schema.tables WHERE table_schema = $1`,
      [schema],
    );
    for (const { name } of tables) {
      await db.query(`ALTER TABLE "${name}" DISABLE TRIGGER ALL`);
    }

    activations = instances.map(
      (instance) =>
        new ActivateSignedContractService(
          new CreateCustomerFromSignedContractService(
            instance.getRepository(CustomersEntity),
            instance.getRepository(ContractsEntity),
            instance.getRepository(LeadsEntity),
            instance.getRepository(SignatureEntity),
          ),
          new CreateEventFromSignedContractService(
            instance.getRepository(EventEntity),
            instance.getRepository(EventAssignmentEntity),
            instance.getRepository(ContractsEntity),
            instance.getRepository(BudgetsEntity),
          ),
          new CreatePaymentsService(
            instance.getRepository(PaymentsEntity),
            instance.getRepository(LeadsEntity),
            {} as AuthorizationService,
          ),
        ),
    );
    receivers = instances.map((instance, index) => {
      const store = new SignatureWebhookInboxService(instance);
      return new ReceiveSignatureWebhookService(
        store,
        new ProcessSignatureWebhookService(
          instance,
          store,
          new ApplySignatureEventService(activations[index]),
        ),
      );
    });
  });

  afterAll(async () => {
    await db?.query(`DROP SCHEMA ${schema} CASCADE`);
    await Promise.all(instances.map((instance) => instance.destroy()));
  });

  beforeEach(async () => {
    contract = await seed();
  });

  it("signs the contract and activates it once everyone signed", async () => {
    await deliver(
      payload("signer_signed_document", { signer: 0, completed: [0] }),
    );
    expect(await status()).toBe(ContractStatus.PENDING_SIGNATURE);

    await deliver(
      payload("signer_signed_document", {
        signer: 1,
        completed: all,
        status: "certificating",
      }),
    );
    expect(await status()).toBe(ContractStatus.SIGNED);
    expect(await activated()).toEqual({ events: 1, payments: 1 });
  });

  it("handles 20 simultaneous copies of one delivery once", async () => {
    const body = payload("document_ready", {
      completed: all,
      status: "certificated",
    });
    await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        deliver(body, "same-delivery", index % 2),
      ),
    );

    expect(await status()).toBe(ContractStatus.SIGNED);
    expect(await activated()).toEqual({ events: 1, payments: 1 });
    expect(await inbox()).toEqual([
      expect.objectContaining({ status: "PROCESSED", attempts: 20 }),
    ]);
  });

  it("does not miss the last signature when both arrive together", async () => {
    for (let round = 0; round < 10; round += 1) {
      contract = await seed();
      await Promise.all([
        deliver(
          payload("signer_signed_document", { signer: 0, completed: [0] }),
          randomUUID(),
          0,
        ),
        deliver(
          payload("signer_signed_document", { signer: 1, completed: [1] }),
          randomUUID(),
          1,
        ),
      ]);

      expect(await status()).toBe(ContractStatus.SIGNED);
      expect(await activated()).toEqual({ events: 1, payments: 1 });
    }
  });

  it.each([
    ["signer_viewed_document", "pending_signature"],
    ["signer_rejected_document", "rejected_by_signer"],
    ["user_rejected_document", "rejected_by_user"],
  ])("a late %s does not undo a signed contract", async (event, state) => {
    await deliver(
      payload("document_ready", { completed: all, status: "certificated" }),
    );
    await deliver(payload(event, { signer: 0, status: state }));

    expect(await status()).toBe(ContractStatus.SIGNED);
    expect(await signatures()).toEqual(["SIGNED", "SIGNED"]);
    expect(await activated()).toEqual({ events: 1, payments: 1 });
  });

  it.each([
    "signer_viewed_document",
    "signature_requested",
    "assignment_created",
    "signer_email_verified",
  ])("%s signs nobody", async (event) => {
    await deliver(payload(event, { signer: 0 }));

    expect(await signatures()).toEqual(["PENDING", "PENDING"]);
    expect(await status()).toBe(ContractStatus.PENDING_SIGNATURE);
  });

  it("records who refused, and only them", async () => {
    await deliver(
      payload("signer_rejected_document", {
        signer: 1,
        status: "rejected_by_signer",
      }),
    );

    expect(await signatures()).toEqual(["PENDING", "REJECTED"]);
    expect(await status()).toBe(ContractStatus.REJECTED);
  });

  it("records the expiration of the document", async () => {
    await deliver(payload("document_expired", { status: "expired" }));

    expect(await signatures()).toEqual(["EXPIRED", "EXPIRED"]);
    expect(await status()).toBe(ContractStatus.EXPIRED);
  });

  it("leaves nothing half done when the activation fails, and recovers", async () => {
    const body = payload("document_ready", {
      completed: all,
      status: "certificated",
    });
    const spy = jest
      .spyOn(activations[0], "execute")
      .mockRejectedValueOnce(new Error("activation failed"));

    await expect(deliver(body, "retried")).rejects.toThrow("activation failed");
    expect(await status()).toBe(ContractStatus.PENDING_SIGNATURE);
    expect(await signatures()).toEqual(["PENDING", "PENDING"]);
    expect((await inbox())[0]).toMatchObject({
      status: "FAILED",
      last_error: "activation failed",
    });

    spy.mockRestore();
    await deliver(body, "retried");
    expect(await status()).toBe(ContractStatus.SIGNED);
    expect((await inbox())[0]).toMatchObject({
      status: "PROCESSED",
      last_error: null,
    });
  });

  it("an older envelope says nothing about a contract sent again", async () => {
    const newer = randomUUID();
    await db.query(
      `UPDATE tb_signatures SET created_at = created_at - interval '1 hour' WHERE envelope_id = $1`,
      [contract.envelopeId],
    );
    await insert("tb_signatures", {
      idtb_contracts: contract.idContracts,
      envelope_id: newer,
      status: "PENDING",
    });

    await deliver(
      payload("signer_rejected_document", {
        signer: 0,
        status: "rejected_by_signer",
      }),
    );
    expect(await signatures()).toEqual(["REJECTED", "PENDING"]);
    expect(await status()).toBe(ContractStatus.PENDING_SIGNATURE);
  });

  it.each([ContractStatus.CANCELED, ContractStatus.CLOSED_WITHOUT_SIGNATURE])(
    "does not reopen a contract that is %s",
    async (current) => {
      await db
        .getRepository(ContractsEntity)
        .update(contract.idContracts, { status: current });
      await deliver(
        payload("document_ready", { completed: all, status: "certificated" }),
      );

      expect(await status()).toBe(current);
      expect(await signatures()).toEqual(["SIGNED", "SIGNED"]);
      expect(await activated()).toEqual({ events: 0, payments: 0 });
    },
  );

  it("tells a cancellation at the provider from one made here", async () => {
    await deliver(
      payload("user_rejected_document", { status: "rejected_by_user" }),
    );
    expect(await status()).toBe(ContractStatus.CANCELED);

    contract = await seed();
    const provider = new FakeSignatureProvider();
    jest
      .spyOn(provider, "cancelRequest")
      .mockImplementation(() =>
        deliver(
          payload("user_rejected_document", { status: "rejected_by_user" }),
        ),
      );
    await makeCancel(provider, db).execute(contract.envelopeId);

    expect(await signatures()).toEqual(["CANCELLED", "CANCELLED"]);
    expect(await status()).toBe(ContractStatus.PENDING_SIGNATURE);
  });

  it("asks for a new delivery while the request is still being saved", async () => {
    const body = payload("signer_signed_document", {
      signer: 0,
      completed: [0],
    });
    const rows: SignatureEntity[] = await db
      .getRepository(SignatureEntity)
      .findBy({ envelopeId: contract.envelopeId });
    await db
      .getRepository(SignatureEntity)
      .delete({ envelopeId: contract.envelopeId });

    await expect(deliver(body, "early")).rejects.toMatchObject({ status: 503 });
    await expect(
      deliver(payload("document_uploaded")),
    ).resolves.toBeUndefined();

    await db.getRepository(SignatureEntity).save(rows);
    await deliver(body, "early");
    expect(await signatures()).toEqual(["SIGNED", "PENDING"]);
  });

  it("ignores documents that are not ours and deliveries without one", async () => {
    await deliver(
      payload("document_ready", {
        envelopeId: "foreign",
        status: "certificated",
      }),
    );
    await deliver({});
    await deliver(null);
    await deliver("text");

    expect(await status()).toBe(ContractStatus.PENDING_SIGNATURE);
  });

  it("activates contracts signed together without clashing", async () => {
    const many: Seed[] = [];
    for (let index = 0; index < 8; index += 1) {
      many.push(await seed("98765432100"));
    }
    await Promise.all(
      many.map((ids, index) =>
        deliver(
          payload("document_ready", {
            completed: all,
            status: "certificated",
            envelopeId: ids.envelopeId,
          }),
          randomUUID(),
          index % 2,
        ),
      ),
    );

    for (const ids of many) {
      expect(await status(ids)).toBe(ContractStatus.SIGNED);
    }
    expect(
      await db.getRepository(CustomersEntity).countBy({
        document: "98765432100",
      }),
    ).toBe(1);
    const events = await db.getRepository(EventEntity).find();
    expect(new Set(events.map((item) => item.eventNumber)).size).toBe(
      events.length,
    );
  });

  it("does not repeat an event number after one was removed", async () => {
    const sign = async () => {
      contract = await seed();
      await deliver(
        payload("document_ready", { completed: all, status: "certificated" }),
      );
      return contract.idContracts;
    };
    const first = await sign();
    await sign();
    await db.getRepository(EventEntity).delete({ idContracts: first });

    await sign();
    expect(await status()).toBe(ContractStatus.SIGNED);
  });

  describe("while another transaction is changing the contract", () => {
    /** The operation starts before the other change is committed. */
    const during = async (
      next: ContractStatus,
      operation: () => Promise<unknown>,
    ) => {
      const runner = instances[1].createQueryRunner();
      await runner.startTransaction();
      await runner.query(
        `UPDATE tb_contracts SET status = $2 WHERE idtb_contracts = $1`,
        [contract.idContracts, next],
      );
      const settled = Promise.allSettled([operation()]);
      await new Promise((resolve) => setTimeout(resolve, 300));
      await runner.commitTransaction();
      await runner.release();

      return (await settled)[0];
    };

    it("a webhook respects the cancellation", async () => {
      const result = await during(ContractStatus.CANCELED, () =>
        deliver(
          payload("document_ready", { completed: all, status: "certificated" }),
        ),
      );

      expect(result.status).toBe("fulfilled");
      expect(await status()).toBe(ContractStatus.CANCELED);
      expect(await activated()).toEqual({ events: 0, payments: 0 });
    });

    it("an edit does not touch a contract that was signed meanwhile", async () => {
      const result = await during(ContractStatus.SIGNED, () =>
        UpdateContractsValidator.validateAndUpdate(
          "user",
          { idContracts: contract.idContracts, sentVia: "whatsapp" },
          db.getRepository(ContractsEntity),
        ),
      );

      expect(result).toMatchObject({
        status: "rejected",
        reason: { status: 403 },
      });
      expect(await status()).toBe(ContractStatus.SIGNED);
    });

    it("closing without signature gives way to the signature", async () => {
      const service = new CloseContractWithoutSignatureService(
        {
          assertPermissionForUserId: jest.fn(),
        } as unknown as AuthorizationService,
        activations[0],
        new CancelEnvelopesService(
          new FakeSignatureProvider(),
          new SignatureCancellationStoreService(db),
        ),
        db,
      );
      const result = await during(ContractStatus.SIGNED, () =>
        service.execute("user", { idContracts: contract.idContracts }),
      );

      expect(result).toMatchObject({
        status: "rejected",
        reason: { status: 400 },
      });
      expect(await status()).toBe(ContractStatus.SIGNED);
    });
  });

  it("still reads the older payload shape", async () => {
    await deliver({
      requestId: contract.envelopeId,
      event: "signature.signed",
      signerId: "signer-1",
      completedAt: "2026-12-01T10:00:00Z",
    });

    expect(await signatures()).toEqual(["PENDING", SignatureStatus.SIGNED]);
  });
});
