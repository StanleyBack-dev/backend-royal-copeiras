import { readBuildInfo } from "../build-info.util";

describe("readBuildInfo", () => {
  it("reads what the deploy passed", () => {
    expect(
      readBuildInfo({
        APP_VERSION: "1.58.0",
        APP_COMMIT_SHA: "ABCDEF1234567",
        APP_DEPLOYED_AT: "2026-12-01T10:00:00Z",
      }),
    ).toEqual({
      version: "1.58.0",
      commit: "abcdef1234567",
      deployedAt: "2026-12-01T10:00:00.000Z",
    });
  });

  it("outside a deploy knows only the package version", () => {
    expect(readBuildInfo({ npm_package_version: "1.57.0" })).toEqual({
      version: "1.57.0",
      commit: null,
      deployedAt: null,
    });
    expect(
      readBuildInfo({ APP_COMMIT_SHA: "<b>", APP_DEPLOYED_AT: "x" }),
    ).toEqual({ version: "dev", commit: null, deployedAt: null });
  });
});
