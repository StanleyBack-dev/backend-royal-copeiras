import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Request } from "express";
import { AppException } from "../exceptions/app-exception";
import { APP_ERRORS } from "../exceptions/app-errors.catalog";
import { safeCompare } from "../security/safe-compare";

/**
 * The scheduled GitHub Actions workflow authenticates with
 * `Authorization: Bearer $CRON_SECRET`. While the secret is unset, every
 * request is rejected.
 */
@Injectable()
export class CronSecretGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const secret = this.config.get<string>("CRON_SECRET");
    const authorization = context
      .switchToHttp()
      .getRequest<Request>()
      .header("authorization");

    if (!secret || !safeCompare(authorization, `Bearer ${secret}`)) {
      throw AppException.from(APP_ERRORS.auth.invalidCronSecret, undefined);
    }
    return true;
  }
}
