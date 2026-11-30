import { SignatureRequestStep } from "../enums/signature-request-step.enum";

export interface SignatureRequestRecord {
  id: string;
  idContracts: string;
  contentHash: string;
  step: SignatureRequestStep;
  envelopeId: string | null;
  signerIds: string[] | null;
}

export interface ClaimedSignatureRequest extends SignatureRequestRecord {
  lockToken: string;
}
