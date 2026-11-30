import { AppException } from "../../../common/exceptions/app-exception";
import { buildRequestFingerprint } from "../utils/build-request-fingerprint.util";
import { normalizeIdempotencyKey } from "../utils/normalize-idempotency-key.util";

describe("buildRequestFingerprint", () => {
  it("ignores field order and undefined fields", () => {
    expect(
      buildRequestFingerprint({ a: 1, b: { c: 2, d: 3 }, e: undefined }),
    ).toBe(buildRequestFingerprint({ b: { d: 3, c: 2 }, a: 1 }));
  });

  it("changes with values and with the order of lists", () => {
    expect(buildRequestFingerprint({ a: 1 })).not.toBe(
      buildRequestFingerprint({ a: 2 }),
    );
    expect(buildRequestFingerprint([1, 2])).not.toBe(
      buildRequestFingerprint([2, 1]),
    );
  });
});

describe("normalizeIdempotencyKey", () => {
  const key = "0b6f3f0e-7a52-4d7e-9c50-2f1d6f1f8a11";

  it("accepts bare and quoted keys", () => {
    expect(normalizeIdempotencyKey(key)).toBe(key);
    expect(normalizeIdempotencyKey(` "${key}" `)).toBe(key);
  });

  it("treats an absent header as no key", () => {
    expect(normalizeIdempotencyKey(undefined)).toBeUndefined();
    expect(normalizeIdempotencyKey("")).toBeUndefined();
  });

  it.each([["short"], ["x".repeat(121)], ["key with spaces 12345"], [[key]]])(
    "rejects %p",
    (raw) => {
      expect(() => normalizeIdempotencyKey(raw)).toThrow(AppException);
    },
  );
});
