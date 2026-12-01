import { BadRequestException } from "@nestjs/common";
import { ConcludeEnvelopeRequest } from "../../signature/interfaces/conclude-envelope.interface";

// Goes into a path of the provider's API.
const ENVELOPE_ID = /^[A-Za-z0-9_-]{1,120}$/;

/** Nothing is applied unless `apply` is exactly true. */
export function parseConcludeEnvelope(body: unknown): ConcludeEnvelopeRequest {
  const source = (body ?? {}) as Record<string, unknown>;
  const envelopeId = source["envelopeId"];

  if (typeof envelopeId !== "string" || !ENVELOPE_ID.test(envelopeId)) {
    throw new BadRequestException("envelopeId is required");
  }

  return { envelopeId, apply: source["apply"] === true };
}
