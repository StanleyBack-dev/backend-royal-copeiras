import { ExecutionContext } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHmac } from "crypto";
import { AssinafyWebhookGuard } from "../guards/assinafy-webhook.guard";
import { isValidWebhookSignature } from "../utils/verify-webhook-signature.util";

const rawBody = Buffer.from('{"account_id":"acc","name":"João"}');
const signingSecret = `whsec_${Buffer.from("a-signing-secret").toString("base64")}`;

function sign(id: string, timestamp: number, body = rawBody) {
  const key = Buffer.from("a-signing-secret");
  return `v1,${createHmac("sha256", key).update(`${id}.${timestamp}.`).update(body).digest("base64")}`;
}

describe("AssinafyWebhookGuard", () => {
  const originalEnv = process.env.NODE_ENV;

  const run = (
    config: Record<string, string>,
    request: {
      headers?: Record<string, string>;
      token?: string;
      accountId?: string;
    } = {},
  ) => {
    const req = {
      header: (name: string) => request.headers?.[name],
      query: { token: request.token },
      body: { account_id: request.accountId ?? "acc" },
      rawBody,
    };
    const guard = new AssinafyWebhookGuard({
      get: (key: string) => config[key],
    } as unknown as ConfigService);
    const attempt = () =>
      guard.canActivate({
        switchToHttp: () => ({ getRequest: () => req }),
      } as unknown as ExecutionContext);

    try {
      return attempt();
    } catch (error) {
      return (error as { getStatus: () => number }).getStatus();
    }
  };

  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
  });

  describe("with the url token", () => {
    const config = {
      ASSINAFY_WEBHOOK_SECRET: "the-token",
      ASSINAFY_ACCOUNT_ID: "acc",
    };

    it("accepts the right token", () => {
      expect(run(config, { token: "the-token" })).toBe(true);
    });

    it.each([undefined, "", "short", "the-tokeX", "a-much-longer-token"])(
      "refuses the token %p",
      (token) => {
        expect(run(config, { token })).toBe(401);
      },
    );

    it("refuses events of another account", () => {
      expect(run(config, { token: "the-token", accountId: "other" })).toBe(401);
    });

    it("accepts the older hmac header", () => {
      const hmac = createHmac("sha256", "the-token")
        .update(rawBody)
        .digest("hex");
      const headers = { "x-assinafy-signature": `sha256=${hmac}` };

      expect(run(config, { headers })).toBe(true);
      expect(run(config, { headers: { "x-assinafy-signature": "bad" } })).toBe(
        401,
      );
    });
  });

  describe("with a signing secret", () => {
    const config = {
      ASSINAFY_WEBHOOK_SIGNING_SECRET: signingSecret,
      ASSINAFY_WEBHOOK_SECRET: "the-token",
    };
    const now = Math.floor(Date.now() / 1000);

    it("accepts a signed delivery and no longer the token alone", () => {
      const headers = {
        "webhook-id": "m1",
        "webhook-timestamp": String(now),
        "webhook-signature": `v1,other ${sign("m1", now)}`,
      };

      expect(run(config, { headers })).toBe(true);
      expect(run(config, { token: "the-token" })).toBe(401);
    });

    it.each([
      ["another id", "m2", now, rawBody],
      ["another body", "m1", now, Buffer.from("{}")],
      ["an old timestamp", "m1", now - 301, rawBody],
      ["a future timestamp", "m1", now + 301, rawBody],
    ])("refuses %s", (_, id, timestamp, body) => {
      const signature =
        Math.abs(timestamp - now) > 300
          ? sign("m1", timestamp)
          : sign("m1", now);

      expect(
        isValidWebhookSignature(
          { id, timestamp: String(timestamp), signature, rawBody: body },
          signingSecret,
          now,
        ),
      ).toBe(false);
    });
  });

  it("without any secret, refuses with a retriable error when deployed", () => {
    process.env.NODE_ENV = "production";
    expect(run({})).toBe(503);
    process.env.NODE_ENV = "beta";
    expect(run({})).toBe(503);
    process.env.NODE_ENV = "development";
    expect(run({})).toBe(true);
  });
});
