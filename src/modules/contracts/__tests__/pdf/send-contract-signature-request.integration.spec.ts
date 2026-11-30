import { ConfigService } from "@nestjs/config";
import { randomUUID } from "crypto";
import { join } from "path";
import { DataSource, Repository } from "typeorm";
import { AuthorizationService } from "../../../auth/services/authorization.service";
import { LeadsEntity } from "../../../leads/entities/leads.entity";
import { CancelEnvelopesService } from "../../../signature/services/cancel-envelopes.service";
import { CreateSignatureRequestService } from "../../../signature/services/create-signature-request.service";
import { ContractsEntity } from "../../entities/contracts.entity";
import { ContractStatus } from "../../enums/contract-status.enum";
import { GenerateContractProposalPdfDocumentService } from "../../services/pdf/generate-contract-proposal-pdf-document.service";
import { SendContractSignatureRequestService } from "../../services/pdf/send-contract-signature-request.service";

/** Runs against a throwaway PostgreSQL (TEST_DATABASE_URL); skipped otherwise. */
const url = process.env.TEST_DATABASE_URL;

(url ? describe : describe.skip)("Contract sending (PostgreSQL)", () => {
  jest.setTimeout(60000);

  const schema = `contract_test_${Date.now()}`;
  let dataSource: DataSource;
  let contracts: Repository<ContractsEntity>;
  let idContracts: string;
  let duringSend: () => Promise<unknown>;
  const createRequest = jest.fn();
  const cancel = jest.fn();
  let service: SendContractSignatureRequestService;

  const send = () => service.execute("user", { idContracts });
  const reload = () => contracts.findOneByOrFail({ idContracts });

  beforeAll(async () => {
    const admin = await new DataSource({ type: "postgres", url }).initialize();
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
    await dataSource.query(`ALTER TABLE tb_contracts DISABLE TRIGGER ALL`);
    contracts = dataSource.getRepository(ContractsEntity);
  });

  afterAll(async () => {
    await dataSource?.query(`DROP SCHEMA ${schema} CASCADE`);
    await dataSource?.destroy();
  });

  beforeEach(async () => {
    idContracts = randomUUID();
    await dataSource.query(
      `INSERT INTO tb_contracts (idtb_contracts, idtb_users, idtb_budgets, idtb_leads, budget_number, contract_number, issue_date, contract_snapshot) VALUES ($1, $2, $3, $4, 'B', $5, now(), '{"lead":{"name":"L"}}')`,
      [
        idContracts,
        randomUUID(),
        randomUUID(),
        randomUUID(),
        idContracts.slice(0, 30),
      ],
    );
    duringSend = () => Promise.resolve();
    cancel.mockReset();
    createRequest.mockReset().mockImplementation(async () => {
      await duringSend();
      return {
        requestId: "doc-1",
        status: "PENDING",
        providerRawStatus: "pending_signature",
      };
    });
    service = new SendContractSignatureRequestService(
      contracts,
      {
        findOne: () => ({ name: "L", email: "l@example.com" }),
      } as unknown as Repository<LeadsEntity>,
      {
        assertPermissionForUserId: jest.fn(),
      } as unknown as AuthorizationService,
      { get: jest.fn() } as unknown as ConfigService,
      {
        execute: createRequest,
      } as unknown as CreateSignatureRequestService,
      {
        scheduleForContract: (_: unknown, id: string) =>
          Promise.resolve([`envelope of ${id}`]),
        attemptAll: cancel,
      } as unknown as CancelEnvelopesService,
      {
        generateFromContract: (contract: ContractsEntity) => ({
          pdfBuffer: Buffer.from(""),
          snapshot: {
            generatedAt: new Date().toISOString() + Math.random(),
            contract: { status: contract.status, body: contract.body },
          },
        }),
      } as unknown as GenerateContractProposalPdfDocumentService,
    );
  });

  it("marks the contract as sent and keeps the rest of the snapshot", async () => {
    await send();

    const contract = await reload();
    expect(contract.status).toBe(ContractStatus.PENDING_SIGNATURE);
    expect(contract.sentVia).toBe("signature_provider");
    expect(contract.contractSnapshot).toEqual({
      lead: { name: "L" },
      signature: { requestId: "doc-1", status: "pending_signature" },
    });
  });

  it("identifies the same content across attempts, and a change in it", async () => {
    await send();
    await send();
    await contracts.update({ idContracts }, { body: "changed" });
    await send();

    const [first, second, third] = createRequest.mock.calls.map(
      (call: unknown[]) => call[1],
    );
    expect(second).toBe(first);
    expect(third).not.toBe(first);
  });

  it("does not undo a signature that arrived while sending", async () => {
    duringSend = () =>
      contracts.update({ idContracts }, { status: ContractStatus.SIGNED });

    await send();

    expect((await reload()).status).toBe(ContractStatus.SIGNED);
    expect(cancel).not.toHaveBeenCalled();
  });

  it("cancels the request when the contract was cancelled while sending", async () => {
    duringSend = () =>
      contracts.update({ idContracts }, { status: ContractStatus.CANCELED });

    await expect(send()).rejects.toMatchObject({ status: 400 });

    expect((await reload()).status).toBe(ContractStatus.CANCELED);
    expect(cancel).toHaveBeenCalledWith([`envelope of ${idContracts}`]);
  });

  it("keeps a snapshot change made while sending", async () => {
    duringSend = () =>
      dataSource.query(
        `UPDATE tb_contracts SET contract_snapshot = contract_snapshot || '{"contractor":{"name":"R"}}' WHERE idtb_contracts = $1`,
        [idContracts],
      );

    await send();

    expect((await reload()).contractSnapshot).toMatchObject({
      contractor: { name: "R" },
      signature: { requestId: "doc-1" },
    });
  });
});
