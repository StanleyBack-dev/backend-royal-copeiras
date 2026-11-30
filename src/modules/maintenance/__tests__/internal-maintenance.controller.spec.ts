import { ExecutionContext } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { IS_PUBLIC_KEY } from "../../../common/decorators/public.decorator";
import { CronSecretGuard } from "../../../common/guards/cron-secret.guard";
import { InternalMaintenanceController } from "../controllers/internal-maintenance.controller";

const SECRET = "a-long-cron-secret";

function attempt(secret: string | undefined, authorization?: string) {
  const guard = new CronSecretGuard({
    get: () => secret,
  } as unknown as ConfigService);
  return () =>
    guard.canActivate({
      switchToHttp: () => ({
        getRequest: () => ({ header: () => authorization }),
      }),
    } as unknown as ExecutionContext);
}

describe("Internal maintenance routes", () => {
  it("accept the secret of the workflow", () => {
    expect(attempt(SECRET, `Bearer ${SECRET}`)()).toBe(true);
  });

  it.each([
    [SECRET, undefined],
    [SECRET, ""],
    [SECRET, "Bearer "],
    [SECRET, SECRET],
    [SECRET, `Bearer ${SECRET}x`],
    [undefined, "Bearer undefined"],
    [undefined, "Bearer "],
    ["", "Bearer "],
  ])("reject the rest (secret %s, header %s)", (secret, header) => {
    expect(attempt(secret, header)).toThrow();
  });

  it("are guarded as a whole", () => {
    expect(
      Reflect.getMetadata("__guards__", InternalMaintenanceController),
    ).toEqual([CronSecretGuard]);
    expect(
      Reflect.getMetadata(IS_PUBLIC_KEY, InternalMaintenanceController),
    ).toBe(true);
  });
});
