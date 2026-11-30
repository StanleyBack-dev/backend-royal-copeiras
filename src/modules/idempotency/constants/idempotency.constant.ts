export const IDEMPOTENCY_KEY_HEADER = "idempotency-key";

/** How long a finished key keeps answering with its stored result. */
export const IDEMPOTENCY_KEY_TTL_SECONDS = 24 * 60 * 60;

/**
 * Lease held while the operation runs. It must outlast the longest request the
 * hosting platform lets run (300s), otherwise a slow execution could have its
 * key taken over while still working.
 */
export const IDEMPOTENCY_LEASE_SECONDS = 330;

export const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9_-]{16,120}$/;
