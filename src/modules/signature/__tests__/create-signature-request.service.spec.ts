import { Repository } from "typeorm";
import { SignatureEntity } from "../entities/signature.entity";
import { SignatureRequestStep } from "../enums/signature-request-step.enum";
import { SignatureStatus } from "../enums/signature-status.enum";
import { SignerType } from "../enums/signer-type.enum";
import { CreateSignatureRequestService } from "../services/create-signature-request.service";
import { SignatureRequestStoreService } from "../services/signature-request-store.service";
import { FakeSignatureProvider } from "./fake-signature.provider";

describe("CreateSignatureRequestService", () => {
  const input = {
    documentName: "doc.pdf",
    documentBase64: "YQ==",
    externalReference: "c-1",
    signers: [
      { name: "Client", email: "client@example.com" },
      { name: "Company", email: "company@example.com" },
    ],
  };
  const claimed = {
    id: "r-1",
    idContracts: "c-1",
    contentHash: "hash-1",
    step: SignatureRequestStep.STARTED,
    envelopeId: null as string | null,
    signerIds: null as string[] | null,
    lockToken: "token",
  };

  let provider: FakeSignatureProvider;
  let find: jest.Mock;
  let store: { [K in keyof SignatureRequestStoreService]: jest.Mock };
  let service: CreateSignatureRequestService;

  beforeEach(() => {
    provider = new FakeSignatureProvider();
    find = jest.fn().mockResolvedValue([]);
    store = {
      claim: jest.fn().mockResolvedValue(claimed),
      claimAbandoned: jest.fn(),
      assertOwned: jest.fn(),
      saveSigners: jest.fn((request, signerIds) =>
        Promise.resolve({ ...request, signerIds }),
      ),
      saveDocument: jest.fn((request, envelopeId) =>
        Promise.resolve({ ...request, envelopeId }),
      ),
      renew: jest.fn(),
      complete: jest.fn(),
      close: jest.fn(),
      release: jest.fn(),
    };
    service = new CreateSignatureRequestService(
      provider,
      { find } as unknown as Repository<SignatureEntity>,
      store as unknown as SignatureRequestStoreService,
    );
  });

  it("records each step and saves both signers at the end", async () => {
    const result = await service.execute(input, "hash-1");

    expect(result.requestId).toBe("doc-1");
    expect(store.saveDocument).toHaveBeenCalledWith(expect.anything(), "doc-1");
    expect(store.complete).toHaveBeenCalledWith(expect.anything(), [
      expect.objectContaining({ signerType: SignerType.CLIENT }),
      expect.objectContaining({ signerType: SignerType.COMPANY }),
    ]);
    expect(store.release).toHaveBeenCalled();
  });

  it("answers 409 without calling the provider while another is running", async () => {
    store.claim.mockResolvedValue(null);

    await expect(service.execute(input, "hash-1")).rejects.toMatchObject({
      status: 409,
    });
    expect(provider.uploads).toBe(0);
  });

  it("does not e-mail the signers after losing the lease", async () => {
    store.renew.mockRejectedValue(new Error("lost"));

    await expect(service.execute(input, "hash-1")).rejects.toThrow("lost");
    expect(provider.emails).toBe(0);
  });

  it("reuses the active envelope of a finished request", async () => {
    store.claim.mockResolvedValue({
      ...claimed,
      step: SignatureRequestStep.COMPLETED,
    });
    find.mockResolvedValueOnce([]).mockResolvedValueOnce([
      {
        envelopeId: "env-1",
        status: SignatureStatus.PENDING,
        signerType: SignerType.CLIENT,
        signatureUrl: "http://sign/1",
      },
    ]);

    await expect(service.execute(input, "hash-1")).resolves.toMatchObject({
      requestId: "env-1",
      signatureUrl: "http://sign/1",
    });
    expect(provider.uploads).toBe(0);
  });

  it("does not hide the result when releasing fails", async () => {
    store.release.mockRejectedValue(new Error("db down"));

    await expect(service.execute(input, "hash-1")).resolves.toMatchObject({
      requestId: "doc-1",
    });
  });

  it("sends without tracking when there is no contract", async () => {
    const result = await service.execute({
      ...input,
      externalReference: undefined,
    });

    expect(result.requestId).toBe("doc-1");
    expect(store.claim).not.toHaveBeenCalled();
  });
});
