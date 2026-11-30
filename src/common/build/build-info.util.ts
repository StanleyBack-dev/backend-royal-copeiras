export interface BuildInfo {
  version: string;
  /** Null outside a deploy. */
  commit: string | null;
  deployedAt: string | null;
}

const SHA = /^[0-9a-f]{7,40}$/i;

/**
 * The deploy workflow passes APP_VERSION (package.json, kept by
 * release-please), APP_COMMIT_SHA and APP_DEPLOYED_AT to the runtime.
 */
export function readBuildInfo(
  env: Record<string, string | undefined> = process.env,
): BuildInfo {
  const commit = env.APP_COMMIT_SHA?.trim() ?? "";
  const deployedAt = new Date(env.APP_DEPLOYED_AT?.trim() ?? "");

  return {
    version:
      env.APP_VERSION?.trim() || env.npm_package_version?.trim() || "dev",
    commit: SHA.test(commit) ? commit.toLowerCase() : null,
    deployedAt: Number.isNaN(deployedAt.getTime())
      ? null
      : deployedAt.toISOString(),
  };
}
