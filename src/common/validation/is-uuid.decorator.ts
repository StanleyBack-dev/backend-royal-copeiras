import { Matches, ValidationOptions } from "class-validator";

const UUID_PATTERN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * Any UUID Postgres accepts. class-validator's own IsUUID also demands a
 * known version, which the ids the database generates with
 * `md5(...)::uuid` don't have.
 */
export function IsUUID(options?: ValidationOptions): PropertyDecorator {
  return Matches(UUID_PATTERN, {
    message: "$property must be a UUID",
    ...options,
  });
}
