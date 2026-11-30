import { createHash, timingSafeEqual } from "crypto";

/** Compares hashes, so neither the content nor the length leaks by timing. */
export function safeCompare(received: unknown, expected: string): boolean {
  if (typeof received !== "string") {
    return false;
  }

  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(received), digest(expected));
}
