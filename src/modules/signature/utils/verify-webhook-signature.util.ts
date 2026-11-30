import { createHmac, createHash, timingSafeEqual } from "crypto";

const TOLERANCE_SECONDS = 300;

export interface SignedDelivery {
  id?: string;
  timestamp?: string;
  signature?: string;
  rawBody?: Buffer;
}

/** Compares hashes, so neither the content nor the length leaks by timing. */
export function isSameSecret(received: unknown, expected: string): boolean {
  if (typeof received !== "string") {
    return false;
  }

  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(received), digest(expected));
}

/** Standard Webhooks (https://www.standardwebhooks.com). */
export function isValidWebhookSignature(
  delivery: SignedDelivery,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  const { id, timestamp, signature, rawBody } = delivery;
  if (!id || !timestamp || !signature || !rawBody) {
    return false;
  }

  const age = Math.abs(nowSeconds - Number(timestamp));
  if (!Number.isFinite(age) || age > TOLERANCE_SECONDS) {
    return false;
  }

  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", key)
    .update(`${id}.${timestamp}.`)
    .update(rawBody)
    .digest("base64");

  return signature
    .split(" ")
    .some((candidate) => isSameSecret(candidate, `v1,${expected}`));
}
