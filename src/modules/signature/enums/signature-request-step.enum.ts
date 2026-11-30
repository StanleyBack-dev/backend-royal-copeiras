/** Recovery points: what is already done at the provider and must not repeat. */
export enum SignatureRequestStep {
  STARTED = "STARTED",
  DOCUMENT_UPLOADED = "DOCUMENT_UPLOADED",
  COMPLETED = "COMPLETED",
}
