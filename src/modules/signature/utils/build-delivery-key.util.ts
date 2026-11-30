import { buildRequestFingerprint } from "../../idempotency/utils/build-request-fingerprint.util";

const MAX_KEY_LENGTH = 180;

/**
 * `webhook-id` is the same on every attempt of a delivery. Older shapes without
 * it are told apart by the event id and, last, by their content.
 */
export function buildDeliveryKey(
  webhookId: unknown,
  eventId: string | undefined,
  payload: unknown,
): string {
  if (
    typeof webhookId === "string" &&
    webhookId.trim() &&
    webhookId.length <= MAX_KEY_LENGTH
  ) {
    return `delivery:${webhookId.trim()}`;
  }

  // The content goes along: an id alone, in an unknown shape, may not be one.
  const content = buildRequestFingerprint(payload);
  return eventId && eventId.length <= 64
    ? `event:${eventId}:${content}`
    : `content:${content}`;
}
