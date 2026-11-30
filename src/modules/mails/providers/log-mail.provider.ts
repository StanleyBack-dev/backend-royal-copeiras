import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { IMailProvider } from "../contracts/mail-provider.contract";
import type { SendMailCommand } from "../contracts/send-mail.command";
import { maskEmail } from "../utils/mask-email.util";

/**
 * Logs who would receive what. The body may carry a temporary password or a
 * recovery code, so it is printed only in development, where it is the only
 * way to finish those flows without a mailbox.
 */
@Injectable()
export class LogMailProvider implements IMailProvider {
  private readonly logger = new Logger(LogMailProvider.name);
  private readonly showBody: boolean;

  constructor(config: ConfigService) {
    this.showBody = config.get<string>("NODE_ENV") === "development";
  }

  send(command: SendMailCommand): Promise<void> {
    const attachments = (command.attachments ?? []).map((file) => file.name);
    this.logger.log(
      `[e-mail não enviado] para=${maskEmail(command.to.email)} assunto="${command.subject}" anexos=${attachments.join(",") || "-"}`,
    );
    if (this.showBody && command.text) {
      this.logger.log(`[corpo, só em development]\n${command.text}`);
    }
    return Promise.resolve();
  }
}
