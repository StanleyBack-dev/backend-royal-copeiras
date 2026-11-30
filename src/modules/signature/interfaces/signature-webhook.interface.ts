import { SignatureStatus } from "../enums/signature-status.enum";
import { WebhookEventStatus } from "../enums/webhook-event-status.enum";

export interface WebhookSigner {
  id?: string;
  email?: string;
  name?: string;
  acceptedTerms: boolean;
}

/** A delivery reduced to what matters here, whatever shape it came in. */
export interface SignatureWebhookEvent {
  eventId?: string;
  name: string;
  envelopeId?: string;
  occurredAt?: Date;
  /** Status of the whole document; undefined while it is still open. */
  documentOutcome?: SignatureStatus;
  /** What the event says about its own signer, if anything. */
  signerOutcome?: SignatureStatus;
  signer: WebhookSigner;
  completedSigners: WebhookSigner[];
  consentingSigners: WebhookSigner[];
  ip?: string;
  userAgent?: string;
}

export interface WebhookDelivery {
  deliveryKey: string;
  eventName: string;
  envelopeId?: string;
  payload: unknown;
}

export interface StoredWebhookEvent {
  id: string;
  status: WebhookEventStatus;
  payload: unknown;
}
