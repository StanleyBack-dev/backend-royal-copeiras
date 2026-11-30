import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHmac } from "crypto";
import type { Request } from "express";
import { AppException } from "../../../common/exceptions/app-exception";
import { APP_ERRORS } from "../../../common/exceptions/app-errors.catalog";
import { isDeployedEnv } from "../../../config/environment.util";
import { safeCompare } from "../../../common/security/safe-compare";
import { isValidWebhookSignature } from "../utils/verify-webhook-signature.util";

type WebhookRequest = Request & { rawBody?: Buffer };

/**
 * With a signing secret, only signed deliveries are accepted. Without one, the
 * token registered in the webhook URL (or the older HMAC header) identifies the
 * provider.
 */
@Injectable()
export class AssinafyWebhookGuard implements CanActivate {
  private readonly logger = new Logger(AssinafyWebhookGuard.name);

  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<WebhookRequest>();
    const signingSecret = this.config.get<string>(
      "ASSINAFY_WEBHOOK_SIGNING_SECRET",
    );
    const token = this.config.get<string>("ASSINAFY_WEBHOOK_SECRET");

    if (signingSecret) {
      return this.accept(
        this.isSigned(request, signingSecret),
        "invalid signature",
      );
    }

    if (!token) {
      return this.handleMissingSecret();
    }

    if (this.hasLegacyHmac(request, token)) {
      return true;
    }

    this.accept(safeCompare(request.query["token"], token), "invalid token");
    return this.accept(this.isOwnAccount(request), "account_id mismatch");
  }

  private isSigned(request: WebhookRequest, secret: string): boolean {
    return isValidWebhookSignature(
      {
        id: request.header("webhook-id"),
        timestamp: request.header("webhook-timestamp"),
        signature: request.header("webhook-signature"),
        rawBody: request.rawBody,
      },
      secret,
    );
  }

  private hasLegacyHmac(request: WebhookRequest, secret: string): boolean {
    const header = request.header("x-assinafy-signature")?.trim();
    if (!header || !request.rawBody) {
      return false;
    }

    const expected = createHmac("sha256", secret)
      .update(request.rawBody)
      .digest("hex");
    return safeCompare(header.replace(/^sha256=/, ""), expected);
  }

  private isOwnAccount(request: WebhookRequest): boolean {
    const expected = this.config.get<string>("ASSINAFY_ACCOUNT_ID");
    const body = request.body as { account_id?: unknown } | undefined;

    return !expected || body?.account_id === expected;
  }

  /**
   * An unprotected webhook would let anyone sign contracts. A 503, unlike a
   * 401, makes the provider keep the events until the secret is configured.
   */
  private handleMissingSecret(): boolean {
    if (isDeployedEnv()) {
      this.logger.error("Webhook refused: no webhook secret is configured");
      throw AppException.from(
        APP_ERRORS.signatures.integrationNotConfigured,
        undefined,
      );
    }

    this.logger.warn("Webhook accepted without a secret (development only)");
    return true;
  }

  private accept(allowed: boolean, reason: string): boolean {
    if (!allowed) {
      this.logger.warn(`Webhook rejected: ${reason}`);
      throw new UnauthorizedException();
    }

    return true;
  }
}
