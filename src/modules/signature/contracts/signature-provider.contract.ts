import { SignatureSignerInputDto } from "../dtos/signature-signer-input.dto";
import { SignatureStatus } from "../enums/signature-status.enum";

export interface ProviderAssignment {
  signingUrls: Array<{ signerId?: string; url?: string }>;
}

export interface ProviderDocument {
  documentId: string;
  assignment?: ProviderAssignment;
}

export interface SignatureStatusResult {
  requestId: string;
  status: SignatureStatus;
  providerRawStatus: string;
  signatureUrl?: string;
  completedAt?: string;
}

export interface ISignatureProvider {
  /** Returns the provider ids in the order of the given signers. */
  ensureSigners(signers: SignatureSignerInputDto[]): Promise<string[]>;
  uploadDocument(name: string, base64Content: string): Promise<string>;
  /** Null when the document is gone, failed, or was already refused or ended. */
  findOpenDocument(documentId: string): Promise<ProviderDocument | null>;
  /** Safe to repeat: a document only ever gets one assignment. */
  createAssignment(
    documentId: string,
    signerIds: string[],
  ): Promise<ProviderAssignment>;
  getRequestStatus(requestId: string): Promise<SignatureStatusResult>;
  /** Cancelling something that no longer exists succeeds. */
  cancelRequest(requestId: string): Promise<void>;
}
