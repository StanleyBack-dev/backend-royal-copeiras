import { SignatureStatus } from "../enums/signature-status.enum";

const STATUS_BY_CODE: Record<string, SignatureStatus> = {
  draft: SignatureStatus.DRAFT,
  uploading: SignatureStatus.PENDING,
  uploaded: SignatureStatus.PENDING,
  metadata_processing: SignatureStatus.PENDING,
  metadata_ready: SignatureStatus.PENDING,
  pending: SignatureStatus.PENDING,
  in_progress: SignatureStatus.PENDING,
  pending_signature: SignatureStatus.PENDING,
  pending_signatures: SignatureStatus.PENDING,
  pending_identity_review: SignatureStatus.PENDING,
  certificating: SignatureStatus.SIGNED,
  certificated: SignatureStatus.SIGNED,
  signed: SignatureStatus.SIGNED,
  completed: SignatureStatus.SIGNED,
  rejected: SignatureStatus.REJECTED,
  declined: SignatureStatus.REJECTED,
  rejected_by_signer: SignatureStatus.REJECTED,
  rejected_by_user: SignatureStatus.CANCELLED,
  cancelled: SignatureStatus.CANCELLED,
  canceled: SignatureStatus.CANCELLED,
  expired: SignatureStatus.EXPIRED,
};

export function mapAssinafyStatus(status?: string): SignatureStatus {
  return (
    STATUS_BY_CODE[(status ?? "").toLowerCase()] ?? SignatureStatus.UNKNOWN
  );
}
