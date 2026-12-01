import { DataSource } from "typeorm";
import { ContractStatus } from "../../contracts/enums/contract-status.enum";
import { parseConcludeEnvelope } from "../../maintenance/utils/parse-conclude-envelope.util";
import type { ISignatureProvider } from "../contracts/signature-provider.contract";
import { SignatureEntity } from "../entities/signature.entity";
import { SignatureStatus } from "../enums/signature-status.enum";
import { ActivateSignedContractService } from "../services/activate-signed-contract.service";
import { ConcludeEnvelopeService } from "../services/conclude-envelope.service";

const { SIGNED, PENDING } = SignatureStatus;

describe("ConcludeEnvelopeService", () => {
  const setup = ({
    outcome = SIGNED as SignatureStatus | undefined | null,
    statuses = [SIGNED, SIGNED],
    contractStatus = ContractStatus.PENDING_SIGNATURE,
    cancelled = false,
  } = {}) => {
    const contract = { idContracts: "contract", status: contractStatus };
    const signatures = statuses.map((status) => ({
      idContracts: "contract",
      status,
    }));
    const manager = {
      findOne: jest.fn((entity: unknown) =>
        Promise.resolve(
          entity === SignatureEntity ? (signatures[0] ?? null) : contract,
        ),
      ),
      find: jest.fn().mockResolvedValue(signatures),
      existsBy: jest.fn().mockResolvedValue(cancelled),
      save: jest.fn(),
    };
    const activate = jest.fn();
    const service = new ConcludeEnvelopeService(
      {
        findDocumentState: jest
          .fn()
          .mockResolvedValue(
            outcome === null ? null : { documentOutcome: outcome },
          ),
      } as unknown as ISignatureProvider,
      {
        transaction: (work: (value: unknown) => unknown) => work(manager),
      } as unknown as DataSource,
      { execute: activate } as unknown as ActivateSignedContractService,
    );
    return { service, manager, activate, contract };
  };

  it("only reports by default", async () => {
    const { service, manager, activate } = setup();

    expect(await service.execute("doc")).toMatchObject({
      idContracts: "contract",
      problems: [],
      concluded: false,
    });
    expect(manager.save).not.toHaveBeenCalled();
    expect(activate).not.toHaveBeenCalled();
  });

  it("concludes the contract when asked to", async () => {
    const { service, manager, activate, contract } = setup();

    expect(await service.execute("doc", true)).toMatchObject({
      concluded: true,
      contractStatus: ContractStatus.SIGNED,
    });
    expect(contract.status).toBe(ContractStatus.SIGNED);
    expect(activate).toHaveBeenCalledWith("contract", manager);
  });

  it.each([
    ["notFoundAtProvider", { outcome: null }],
    ["notSignedAtProvider", { outcome: PENDING }],
    ["unknown", { statuses: [] }],
    ["signaturesIncomplete", { statuses: [SIGNED, PENDING] }],
    ["contractNotPending", { contractStatus: ContractStatus.SIGNED }],
    ["cancellationDecided", { cancelled: true }],
  ])("refuses: %s", async (problem, options) => {
    const { service, manager, activate } = setup(options);

    const report = await service.execute("doc", true);

    expect(report.problems).toContain(problem);
    expect(report.concluded).toBe(false);
    expect(manager.save).not.toHaveBeenCalled();
    expect(activate).not.toHaveBeenCalled();
  });
});

describe("parseConcludeEnvelope", () => {
  it.each([[undefined], ["true"], [1], [false]])(
    "does not apply with %s",
    (apply) => {
      expect(parseConcludeEnvelope({ envelopeId: "doc-1", apply })).toEqual({
        envelopeId: "doc-1",
        apply: false,
      });
    },
  );

  it("applies with true", () => {
    expect(
      parseConcludeEnvelope({ envelopeId: "doc-1", apply: true }).apply,
    ).toBe(true);
  });

  it.each([[undefined], [null], [{}], [{ envelopeId: "../accounts" }]])(
    "rejects %j",
    (body) => {
      expect(() => parseConcludeEnvelope(body)).toThrow();
    },
  );
});
