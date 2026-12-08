/**
 * A key is unique per user + scope, so the same value sent to two different
 * operations never collides.
 */
export enum IdempotencyScope {
  SEND_CONTRACT_SIGNATURE_REQUEST = "contracts.send-signature-request",
  CLOSE_CONTRACT_WITHOUT_SIGNATURE = "contracts.close-without-signature",
  CONFIRM_CONTRACT_SIGNATURE = "contracts.confirm-signature",
  CREATE_SIGNATURE_REQUEST = "signatures.create-request",
}
