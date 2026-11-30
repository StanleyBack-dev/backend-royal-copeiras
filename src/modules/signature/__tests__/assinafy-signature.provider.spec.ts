import { ConfigService } from "@nestjs/config";
import { SignatureStatus } from "../enums/signature-status.enum";
import { AssinafyHttpClient } from "../providers/assinafy-http.client";
import { AssinafySignatureProvider } from "../providers/assinafy-signature.provider";

type Reply = { status?: number; data?: unknown; body?: string } | Error;

describe("AssinafySignatureProvider", () => {
  const config: Record<string, unknown> = {
    ASSINAFY_BASE_URL: "http://provider",
    ASSINAFY_API_KEY: "key",
    ASSINAFY_ACCOUNT_ID: "acc",
  };
  const originalFetch = global.fetch;
  let calls: string[];
  let provider: AssinafySignatureProvider;

  const script = (replies: Record<string, Reply[]>) => {
    global.fetch = jest.fn((url: string, init: RequestInit) => {
      const key = `${init.method} ${url.replace("http://provider", "").split("?")[0]}`;
      calls.push(key);
      const queue = replies[key] ?? [];
      const reply = queue.length > 1 ? queue.shift()! : queue[0];
      if (!reply) throw new Error(`unexpected ${key}`);
      if (reply instanceof Error) return Promise.reject(reply);
      const status = reply.status ?? 200;
      return Promise.resolve(
        new Response(
          reply.body ??
            JSON.stringify({ status, message: "", data: reply.data }),
          { status },
        ),
      );
    }) as unknown as typeof fetch;
  };
  const DOC = "GET /documents/d1";
  const ASSIGN = "POST /documents/d1/assignments";
  const assignment = {
    id: "a1",
    signing_urls: [{ signer_id: "s1", url: "http://sign/1" }],
  };

  beforeEach(() => {
    calls = [];
    provider = new AssinafySignatureProvider(
      new AssinafyHttpClient({
        get: (key: string) => config[key],
      } as unknown as ConfigService),
    );
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("repeats a read that failed for a moment", async () => {
    script({
      [DOC]: [
        { status: 503, body: "" },
        new Error("network"),
        { data: { id: "d1", status: "pending_signature" } },
      ],
    });

    expect((await provider.getRequestStatus("d1")).status).toBe(
      SignatureStatus.PENDING,
    );
    expect(calls).toHaveLength(3);
  });

  it("never repeats an upload whose outcome is unknown", async () => {
    script({ "POST /accounts/acc/documents": [new Error("timeout")] });

    await expect(provider.uploadDocument("a.pdf", "YQ==")).rejects.toThrow();
    expect(calls).toHaveLength(1);
  });

  it("repeats a POST refused by the rate limit", async () => {
    script({
      "POST /accounts/acc/documents": [
        { status: 429, body: "" },
        { data: { id: "d1" } },
      ],
    });

    await expect(provider.uploadDocument("a.pdf", "YQ==")).resolves.toBe("d1");
  });

  it.each<[string, Reply]>([
    ["the answer is lost", new Error("timeout")],
    ["the provider says it exists already", { status: 400, body: "exists" }],
    ["the provider breaks after creating it", { status: 500, body: "" }],
  ])("adopts the assignment when %s", async (_, reply) => {
    script({
      [ASSIGN]: [reply],
      [DOC]: [{ data: { id: "d1", status: "pending_signature", assignment } }],
    });

    const result = await provider.createAssignment("d1", ["s1"]);

    expect(result.signingUrls).toEqual([
      { signerId: "s1", url: "http://sign/1" },
    ]);
    expect(calls.filter((call) => call === ASSIGN)).toHaveLength(1);
  });

  it("fails when the assignment really was not created", async () => {
    script({
      [ASSIGN]: [{ status: 400, body: "invalid" }],
      [DOC]: [{ data: { id: "d1", status: "uploaded", assignment: null } }],
    });

    await expect(provider.createAssignment("d1", ["s1"])).rejects.toThrow();
  });

  it.each([
    ["pending_signature", true],
    ["metadata_processing", true],
    ["certificated", true],
    ["failed", false],
    ["rejected_by_signer", false],
    ["rejected_by_user", false],
    ["expired", false],
  ])("document %s can be continued: %s", async (status, open) => {
    script({ [DOC]: [{ data: { id: "d1", status } }] });

    expect((await provider.findOpenDocument("d1")) !== null).toBe(open);
  });

  it("treats a missing document as nothing to continue or to cancel", async () => {
    script({
      [DOC]: [{ status: 404, body: "" }],
      "DELETE /documents/d1": [{ status: 404, body: "" }],
    });

    await expect(provider.findOpenDocument("d1")).resolves.toBeNull();
    await expect(provider.cancelRequest("d1")).resolves.toBeUndefined();
  });

  it("does not report as cancelled what could not be cancelled", async () => {
    script({ "DELETE /documents/d1": [{ status: 400, body: "certificated" }] });

    await expect(provider.cancelRequest("d1")).rejects.toThrow();
  });

  it("finds the signer another request has just created", async () => {
    script({
      "GET /accounts/acc/signers": [
        { data: [] },
        { data: [{ id: "s1", email: "A@example.com" }] },
      ],
      "POST /accounts/acc/signers": [{ status: 400, body: "exists" }],
    });

    await expect(
      provider.ensureSigners([{ name: "A", email: "a@example.com" }]),
    ).resolves.toEqual(["s1"]);
  });
});
