import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  Query,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Public } from "../../../common/decorators/public.decorator";
import { AssinafyWebhookGuard } from "../guards/assinafy-webhook.guard";
import { ReceiveSignatureWebhookService } from "../services/receive-signature-webhook.service";
import { isSameSecret } from "../utils/verify-webhook-signature.util";

@Controller()
export class SignatureWebhookController {
  constructor(
    private readonly receiver: ReceiveSignatureWebhookService,
    private readonly config: ConfigService,
  ) {}

  @Get("api/signatures/webhook")
  @Public()
  @HttpCode(200)
  verifyWebhook(@Query("token") token?: string) {
    const expected = this.config.get<string>("ASSINAFY_WEBHOOK_SECRET");
    if (expected && !isSameSecret(token, expected)) {
      throw new UnauthorizedException();
    }
    return { ok: true };
  }

  /** The second path is the older address, kept for endpoints registered on it. */
  @Post(["api/signatures/webhook", "signature/webhook/assinafy"])
  @Public()
  @UseGuards(AssinafyWebhookGuard)
  @HttpCode(200)
  async handleWebhook(
    @Body() body: unknown,
    @Headers("webhook-id") webhookId?: string,
  ) {
    await this.receiver.execute(body, webhookId);
    return { ok: true };
  }
}
