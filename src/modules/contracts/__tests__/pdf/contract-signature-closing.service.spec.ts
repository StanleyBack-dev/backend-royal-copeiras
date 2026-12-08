import { DataSource } from "typeorm";
import { AuthorizationService } from "../../../auth/services/authorization.service";
import { ActivateSignedContractService } from "../../../signature/services/activate-signed-contract.service";
import { CancelEnvelopesService } from "../../../signature/services/cancel-envelopes.service";
import { ContractStatus } from "../../enums/contract-status.enum";
import { ContractsEntity } from "../../entities/contracts.entity";
import { CloseContractWithoutSignatureService } from "../../services/pdf/close-contract-without-signature.service";
import { ConfirmContractSignatureService } from "../../services/pdf/confirm-contract-signature.service";

function setup(status: ContractStatus, completedEnvelopes: unknown[] = []) {
  const contract = Object.assign(new ContractsEntity(), {
    idContracts: "contract-1",
    status,
  });
  const repo = {
    findOne: jest.fn().mockResolvedValue(contract),
    save: jest.fn((entity: ContractsEntity) => Promise.resolve(entity)),
  };
  const manager = {
    getRepository: jest.fn(() => repo),
    query: jest.fn().mockResolvedValue(completedEnvelopes),
  };
  const dataSource = {
    transaction: jest.fn((work: (m: typeof manager) => unknown) =>
      work(manager),
    ),
  } as unknown as DataSource;
  const authorization = {
    assertPermissionForUserId: jest.fn().mockResolvedValue(undefined),
  } as unknown as AuthorizationService;
  const activate = {
    execute: jest.fn().mockResolvedValue(undefined),
  } as unknown as jest.Mocked<ActivateSignedContractService>;
  const cancelEnvelopes = {
    scheduleForContract: jest.fn().mockResolvedValue(["envelope-pending"]),
    attemptAll: jest.fn().mockResolvedValue(undefined),
  } as unknown as jest.Mocked<CancelEnvelopesService>;

  return {
    contract,
    activate,
    cancelEnvelopes,
    close: new CloseContractWithoutSignatureService(
      authorization,
      activate,
      cancelEnvelopes,
      dataSource,
    ),
    confirm: new ConfirmContractSignatureService(
      authorization,
      activate,
      cancelEnvelopes,
      dataSource,
    ),
  };
}

describe("CloseContractWithoutSignatureService", () => {
  it.each([
    ContractStatus.GENERATED,
    ContractStatus.PENDING_SIGNATURE,
    ContractStatus.EXPIRED,
    ContractStatus.REJECTED,
  ])("closes a %s contract and activates it", async (status) => {
    const { close, contract, activate, cancelEnvelopes } = setup(status);

    await close.execute("user", { idContracts: "contract-1" });

    expect(contract.status).toBe(ContractStatus.CLOSED_WITHOUT_SIGNATURE);
    expect(activate.execute).toHaveBeenCalledWith(
      "contract-1",
      expect.anything(),
    );
    expect(cancelEnvelopes.attemptAll).toHaveBeenCalledWith([
      "envelope-pending",
    ]);
  });

  it.each([ContractStatus.SIGNED, ContractStatus.CANCELED])(
    "refuses a %s contract",
    async (status) => {
      const { close, activate } = setup(status);

      await expect(
        close.execute("user", { idContracts: "contract-1" }),
      ).rejects.toThrow();
      expect(activate.execute).not.toHaveBeenCalled();
    },
  );
});

describe("ConfirmContractSignatureService", () => {
  it("signs a pending contract with an envelope signed by everyone", async () => {
    const { confirm, contract, activate, cancelEnvelopes } = setup(
      ContractStatus.PENDING_SIGNATURE,
      [{ envelope_id: "envelope-signed" }],
    );

    await confirm.execute("user", { idContracts: "contract-1" });

    expect(contract.status).toBe(ContractStatus.SIGNED);
    expect(activate.execute).toHaveBeenCalledWith(
      "contract-1",
      expect.anything(),
    );
    expect(cancelEnvelopes.attemptAll).toHaveBeenCalledWith([
      "envelope-pending",
    ]);
  });

  it("refuses when no envelope was signed by everyone", async () => {
    const { confirm, contract, activate } = setup(
      ContractStatus.PENDING_SIGNATURE,
    );

    await expect(
      confirm.execute("user", { idContracts: "contract-1" }),
    ).rejects.toThrow();
    expect(contract.status).toBe(ContractStatus.PENDING_SIGNATURE);
    expect(activate.execute).not.toHaveBeenCalled();
  });

  it("refuses a contract that is not pending signature", async () => {
    const { confirm, activate } = setup(ContractStatus.SIGNED, [
      { envelope_id: "envelope-signed" },
    ]);

    await expect(
      confirm.execute("user", { idContracts: "contract-1" }),
    ).rejects.toThrow();
    expect(activate.execute).not.toHaveBeenCalled();
  });
});
