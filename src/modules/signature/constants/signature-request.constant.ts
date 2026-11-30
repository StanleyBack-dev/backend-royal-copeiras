export const SIGNATURE_PROVIDER_NAME = "assinafy";

/**
 * Must outlast the longest request the hosting platform lets run (300s), so a
 * slow execution never has its request taken over while still working.
 */
export const SIGNATURE_REQUEST_LEASE_SECONDS = 330;
