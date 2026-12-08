import { IdempotencyScope } from "../../../idempotency/enums/idempotency-scope.enum";
import { IdempotencyService } from "../../../idempotency/services/idempotency.service";
import { ConfirmContractSignatureResolver } from "../../resolvers/pdf/confirm-contract-signature.resolver";
import { ConfirmContractSignatureService } from "../../services/pdf/confirm-contract-signature.service";

describe("ConfirmContractSignatureResolver", () => {
  it("confirms the contract once per idempotency key", async () => {
    const execute = jest.fn().mockResolvedValue(undefined);
    const idempotency = {
      execute: jest.fn((_options, work: () => Promise<unknown>) => work()),
    };
    const resolver = new ConfirmContractSignatureResolver(
      { execute } as unknown as ConfirmContractSignatureService,
      idempotency as unknown as IdempotencyService,
    );

    const result = await resolver.confirmContractSignature(
      { idUsers: "user-1" },
      { idContracts: "contract-1" },
      "key-1",
    );

    expect(idempotency.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-1",
        scope: IdempotencyScope.CONFIRM_CONTRACT_SIGNATURE,
        key: "key-1",
      }),
      expect.any(Function),
    );
    expect(execute).toHaveBeenCalledWith("user-1", {
      idContracts: "contract-1",
    });
    expect(result.success).toBe(true);
  });
});
