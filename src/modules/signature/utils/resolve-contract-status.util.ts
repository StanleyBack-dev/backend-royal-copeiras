import { ContractStatus } from "../../contracts/enums/contract-status.enum";
import { SignatureEntity } from "../entities/signature.entity";
import { SignatureStatus } from "../enums/signature-status.enum";

/** Undefined while the envelope has no outcome for the contract. */
export function resolveContractStatus(
  signatures: SignatureEntity[],
): ContractStatus | undefined {
  const has = (status: SignatureStatus) =>
    signatures.some((item) => item.status === status);

  if (
    signatures.length > 0 &&
    signatures.every((item) => item.status === SignatureStatus.SIGNED)
  ) {
    return ContractStatus.SIGNED;
  }
  if (has(SignatureStatus.REJECTED)) return ContractStatus.REJECTED;
  if (has(SignatureStatus.CANCELLED)) return ContractStatus.CANCELED;
  if (has(SignatureStatus.EXPIRED)) return ContractStatus.EXPIRED;

  return undefined;
}
