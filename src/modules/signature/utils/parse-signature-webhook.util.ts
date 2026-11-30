import { SignatureStatus } from "../enums/signature-status.enum";
import {
  SignatureWebhookEvent,
  WebhookSigner,
} from "../interfaces/signature-webhook.interface";
import { mapAssinafyStatus } from "./map-assinafy-status.util";

type Json = Record<string, unknown>;

/** Matched by exact name: most events contain "sign" without being one. */
const SIGNER_OUTCOME_BY_EVENT: Record<string, SignatureStatus> = {
  signer_signed_document: SignatureStatus.SIGNED,
  "signature.signed": SignatureStatus.SIGNED,
  signer_rejected_document: SignatureStatus.REJECTED,
};

const FINAL_STATUSES = [
  SignatureStatus.SIGNED,
  SignatureStatus.REJECTED,
  SignatureStatus.CANCELLED,
  SignatureStatus.EXPIRED,
];

const MAX_USER_AGENT_LENGTH = 255;
const MAX_IP_LENGTH = 60;

function asObject(value: unknown): Json {
  return typeof value === "object" && value !== null ? (value as Json) : {};
}

function asArray(value: unknown): Json[] {
  return Array.isArray(value) ? value.map(asObject) : [];
}

function asText(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/** Dates come as unix seconds in events and as ISO text in some resources. */
function asDate(value: unknown): Date | undefined {
  const date =
    typeof value === "number"
      ? new Date(value * 1000)
      : new Date(asText(value) ?? "");

  return Number.isNaN(date.getTime()) ? undefined : date;
}

function firstDate(...values: unknown[]): Date | undefined {
  return values.map(asDate).find((date) => date !== undefined);
}

function toSigner(source: Json): WebhookSigner {
  return {
    id: asText(source["id"]),
    email: asText(source["email"]),
    name: asText(source["full_name"]) ?? asText(source["name"]),
    acceptedTerms: source["has_accepted_terms"] === true,
  };
}

export function parseSignatureWebhook(payload: unknown): SignatureWebhookEvent {
  const body = asObject(payload);
  const document = asObject(body["object"] ?? body["objeto"]);
  const assignment = asObject(document["assignment"] ?? document["atribuição"]);
  const origin = asObject(body["origin"]);
  const subject = asObject(body["subject"] ?? body["signer"]);
  const name = (asText(body["event"]) ?? "").toLowerCase();
  const items = asArray(assignment["items"]);

  const documentStatus = mapAssinafyStatus(asText(document["status"]));
  const eventId = body["id"];

  return {
    eventId: typeof eventId === "number" ? String(eventId) : asText(eventId),
    name,
    envelopeId:
      asText(document["id"]) ??
      asText(body["requestId"]) ??
      asText(body["request_id"]),
    occurredAt: firstDate(
      body["created_at"],
      document["updated_at"],
      body["updated_at"],
      body["completed_at"],
      body["completedAt"],
    ),
    documentOutcome: FINAL_STATUSES.includes(documentStatus)
      ? documentStatus
      : undefined,
    signerOutcome: SIGNER_OUTCOME_BY_EVENT[name],
    signer: {
      ...toSigner(subject),
      id:
        asText(subject["id"]) ??
        asText(body["signerId"]) ??
        asText(body["signer_id"]),
    },
    completedSigners: [
      ...items
        .filter(
          (item) =>
            item["completed"] === true ||
            asText(item["value"])?.toUpperCase() === "SIGNED",
        )
        .map((item) => toSigner(asObject(item["signer"]))),
      ...asArray(assignment["signers"])
        .filter((signer) => signer["completed"] === true)
        .map(toSigner),
    ],
    consentingSigners: [subject, ...items.map((i) => asObject(i["signer"]))]
      .map(toSigner)
      .filter((signer) => signer.acceptedTerms),
    ip: asText(origin["ip"])?.slice(0, MAX_IP_LENGTH),
    userAgent: (
      asText(origin["user-agent"]) ?? asText(origin["user_agent"])
    )?.slice(0, MAX_USER_AGENT_LENGTH),
  };
}
