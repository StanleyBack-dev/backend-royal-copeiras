export type ConcludeEnvelopeProblem =
  | "notFoundAtProvider"
  | "notSignedAtProvider"
  | "unknown"
  | "contractNotPending"
  | "signaturesIncomplete"
  | "cancellationDecided";

export interface ConcludeEnvelopeRequest {
  envelopeId: string;
  /** False: only says what would be done. */
  apply: boolean;
}

export interface ConcludeEnvelopeReport {
  envelopeId: string;
  idContracts?: string;
  contractStatus?: string;
  /** What keeps it from being concluded; empty when nothing does. */
  problems: ConcludeEnvelopeProblem[];
  concluded: boolean;
}
