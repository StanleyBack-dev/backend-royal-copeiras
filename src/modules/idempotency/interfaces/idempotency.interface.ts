import { IdempotencyKeyStatus } from "../enums/idempotency-key-status.enum";
import { IdempotencyScope } from "../enums/idempotency-scope.enum";

export interface IdempotentOperation {
  userId: string;
  scope: IdempotencyScope;
  key?: string;
  payload: unknown;
}

export interface IdempotencyKeyIdentity {
  userId: string;
  scope: IdempotencyScope;
  key: string;
  fingerprint: string;
}

export interface IdempotencyKeyRecord {
  id: string;
  status: IdempotencyKeyStatus;
  fingerprint: string;
  response: unknown;
}

export interface IdempotencyClaim {
  id: string;
  lockToken: string;
}
