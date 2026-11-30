import { SignerType } from "../enums/signer-type.enum";

/** Who signs, in the order the signers are sent. */
export const SIGNER_TYPES = [SignerType.CLIENT, SignerType.COMPANY];

export const SIGNATURE_PROVIDER_NAME = "assinafy";

/**
 * Must outlast the longest request the hosting platform lets run (300s), so a
 * slow execution never has its request taken over while still working.
 */
export const SIGNATURE_REQUEST_LEASE_SECONDS = 330;
