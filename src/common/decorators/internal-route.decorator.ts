import { applyDecorators, UseGuards } from "@nestjs/common";
import { CronSecretGuard } from "../guards/cron-secret.guard";
import { Public } from "./public.decorator";

/** Routes of the scheduled workflow: CRON_SECRET replaces the user session. */
export const InternalRoute = () =>
  applyDecorators(Public(), UseGuards(CronSecretGuard));
