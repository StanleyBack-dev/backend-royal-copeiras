import { AppException } from "../../../common/exceptions/app-exception";
import { IdempotencyKeyStatus } from "../enums/idempotency-key-status.enum";
import { IdempotencyScope } from "../enums/idempotency-scope.enum";
import { IdempotencyKeyStoreService } from "../services/idempotency-key-store.service";
import { IdempotencyService } from "../services/idempotency.service";
import { buildRequestFingerprint } from "../utils/build-request-fingerprint.util";

describe("IdempotencyService", () => {
  const payload = { idContracts: "c-1" };
  const operation = {
    userId: "u-1",
    scope: IdempotencyScope.SEND_CONTRACT_SIGNATURE_REQUEST,
    key: "key-0123456789abcdef",
    payload,
  };
  const claim = { id: "id-1", lockToken: "token-1" };

  let store: jest.Mocked<
    Pick<IdempotencyKeyStoreService, "claim" | "find" | "complete" | "fail">
  >;
  let service: IdempotencyService;

  const getStatus = async (promise: Promise<unknown>) => {
    const error: unknown = await promise.catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AppException);
    return (error as AppException).getStatus();
  };

  beforeEach(() => {
    store = {
      claim: jest.fn().mockResolvedValue(claim),
      find: jest.fn().mockResolvedValue(null),
      complete: jest.fn().mockResolvedValue(true),
      fail: jest.fn().mockResolvedValue(true),
    };
    service = new IdempotencyService(
      store as unknown as IdempotencyKeyStoreService,
    );
  });

  it("runs the handler and stores its result", async () => {
    const handler = jest.fn().mockResolvedValue({ requestId: "env-1" });

    await expect(service.execute(operation, handler)).resolves.toEqual({
      requestId: "env-1",
    });
    expect(store.complete).toHaveBeenCalledWith(claim, { requestId: "env-1" });
  });

  it("replays the stored result without running the handler", async () => {
    store.claim.mockResolvedValue(null);
    store.find.mockResolvedValue({
      id: "id-1",
      status: IdempotencyKeyStatus.COMPLETED,
      fingerprint: buildRequestFingerprint(payload),
      response: { requestId: "env-1" },
    });
    const handler = jest.fn();

    await expect(service.execute(operation, handler)).resolves.toEqual({
      requestId: "env-1",
    });
    expect(handler).not.toHaveBeenCalled();
  });

  it("answers 409 while the first request is still running", async () => {
    store.claim.mockResolvedValue(null);
    store.find.mockResolvedValue({
      id: "id-1",
      status: IdempotencyKeyStatus.PROCESSING,
      fingerprint: buildRequestFingerprint(payload),
      response: null,
    });

    expect(await getStatus(service.execute(operation, jest.fn()))).toBe(409);
  });

  it("answers 422 when the key was used with another payload", async () => {
    store.claim.mockResolvedValue(null);
    store.find.mockResolvedValue({
      id: "id-1",
      status: IdempotencyKeyStatus.COMPLETED,
      fingerprint: "another",
      response: null,
    });

    expect(await getStatus(service.execute(operation, jest.fn()))).toBe(422);
  });

  it("frees the key and keeps the original error when the handler fails", async () => {
    const failure = new Error("provider down");
    store.fail.mockRejectedValue(new Error("database down"));

    await expect(
      service.execute(operation, jest.fn().mockRejectedValue(failure)),
    ).rejects.toBe(failure);
    expect(store.fail).toHaveBeenCalledWith(claim);
    expect(store.complete).not.toHaveBeenCalled();
  });

  it("does not turn a finished operation into an error when storing fails", async () => {
    store.complete.mockRejectedValue(new Error("database down"));

    await expect(
      service.execute(operation, jest.fn().mockResolvedValue("done")),
    ).resolves.toBe("done");
    expect(store.fail).not.toHaveBeenCalled();
  });

  it("does not run the handler when the claim itself fails", async () => {
    store.claim.mockRejectedValue(new Error("database down"));
    const handler = jest.fn();

    await expect(service.execute(operation, handler)).rejects.toThrow(
      "database down",
    );
    expect(handler).not.toHaveBeenCalled();
  });

  it("still runs for clients that do not send the key", async () => {
    const handler = jest.fn().mockResolvedValue("done");

    await expect(
      service.execute({ ...operation, key: undefined }, handler),
    ).resolves.toBe("done");
    expect(store.claim).not.toHaveBeenCalled();
  });
});
