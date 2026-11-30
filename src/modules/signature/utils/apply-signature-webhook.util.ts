import { SignatureEntity } from "../entities/signature.entity";
import { SignatureStatus } from "../enums/signature-status.enum";
import {
  SignatureWebhookEvent,
  WebhookSigner,
} from "../interfaces/signature-webhook.interface";

const FINAL_STATUSES = [
  SignatureStatus.SIGNED,
  SignatureStatus.REJECTED,
  SignatureStatus.CANCELLED,
  SignatureStatus.EXPIRED,
];

/**
 * The signer is found by its provider id or by an e-mail that belongs to a
 * single signature. Never by position: that would credit somebody else.
 */
export function findSignature(
  signatures: SignatureEntity[],
  signer: WebhookSigner,
): SignatureEntity | undefined {
  const byId = signer.id
    ? signatures.find((item) => item.providerSignerId === signer.id)
    : undefined;
  if (byId || !signer.email) {
    return byId;
  }

  const email = signer.email.toLowerCase();
  const byEmail = signatures.filter(
    (item) => item.signedByEmail?.toLowerCase() === email,
  );
  return byEmail.length === 1 ? byEmail[0] : undefined;
}

/**
 * A signature only moves forward: once it has an outcome, later or repeated
 * events do not change it, so the order of arrival does not matter.
 */
function settle(
  signature: SignatureEntity,
  outcome: SignatureStatus,
  at: Date,
): boolean {
  if (FINAL_STATUSES.includes(signature.status)) {
    return false;
  }

  signature.status = outcome;
  if (outcome === SignatureStatus.SIGNED) {
    signature.signedAt = signature.signedAt ?? at;
  }
  return true;
}

/** Updates the signatures in place; true when any of them got an outcome. */
export function applySignatureWebhook(
  signatures: SignatureEntity[],
  event: SignatureWebhookEvent,
  now = new Date(),
): boolean {
  const at = event.occurredAt ?? now;
  let changed = false;

  const own = findSignature(signatures, event.signer);
  if (own) {
    own.signerIp = event.ip ?? own.signerIp;
    own.signerUserAgent = event.userAgent ?? own.signerUserAgent;
    own.providerEventId = event.eventId ?? own.providerEventId;
    if (event.signerOutcome) {
      changed = settle(own, event.signerOutcome, at) || changed;
    }
  }

  for (const signer of event.consentingSigners) {
    const signature = findSignature(signatures, signer);
    if (signature) {
      signature.consentAt = signature.consentAt ?? at;
    }
  }

  for (const signer of event.completedSigners) {
    const signature = findSignature(signatures, signer);
    if (signature) {
      changed = settle(signature, SignatureStatus.SIGNED, at) || changed;
    }
  }

  // A refusal belongs to who refused. Only when nobody can be told apart does
  // the outcome of the document settle everyone still pending.
  const outcome = event.documentOutcome;
  const isRefusalSettled =
    outcome === SignatureStatus.REJECTED &&
    signatures.some((item) => item.status === SignatureStatus.REJECTED);
  if (outcome && !isRefusalSettled) {
    for (const signature of signatures) {
      changed = settle(signature, outcome, at) || changed;
    }
  }

  return changed;
}
