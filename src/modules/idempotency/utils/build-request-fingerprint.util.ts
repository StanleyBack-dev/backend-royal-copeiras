import { createHash } from "crypto";

function toCanonical(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(toCanonical);
  }

  if (value && typeof value === "object" && !(value instanceof Date)) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, entry]) => entry !== undefined)
        .sort(([left], [right]) => (left < right ? -1 : 1))
        .map(([key, entry]) => [key, toCanonical(entry)]),
    );
  }

  return value;
}

/** Same content always hashes the same, whatever the order of its fields. */
export function buildRequestFingerprint(payload: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(toCanonical(payload)) ?? "")
    .digest("hex");
}
