import { AppException } from "../../../common/exceptions/app-exception";
import { APP_ERRORS } from "../../../common/exceptions/app-errors.catalog";
import { IDEMPOTENCY_KEY_PATTERN } from "../constants/idempotency.constant";

/**
 * The IETF draft defines the header as a quoted string, while most clients
 * send it bare; both are accepted.
 */
export function normalizeIdempotencyKey(raw: unknown): string | undefined {
  if (raw === undefined || raw === null || raw === "") {
    return undefined;
  }

  const value =
    typeof raw === "string" ? raw.trim().replace(/^"(.*)"$/, "$1") : "";

  if (!IDEMPOTENCY_KEY_PATTERN.test(value)) {
    throw AppException.from(APP_ERRORS.idempotency.keyInvalid, undefined);
  }

  return value;
}
