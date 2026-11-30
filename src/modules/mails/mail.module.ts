import { Logger, Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { BrevoMailProvider } from "./providers/brevo-mail.provider";
import { DevRedirectMailProvider } from "./providers/dev-redirect-mail.provider";
import { LogMailProvider } from "./providers/log-mail.provider";
import { resolveMailDelivery } from "./utils/mail-delivery.util";
import { MAIL_PROVIDER_TOKEN } from "./contracts/mail.tokens";
import { WorkflowFailureEmailService } from "./services/workflow-failure-email.service";
import { PasswordRecoveryEmailService } from "./services/password-recovery-email.service";
import { UserOnboardingEmailService } from "./services/user-onboarding-email.service";
import { PublicBudgetRequestNotificationEmailService } from "./services/public-budget-request-notification-email.service";

@Module({
  providers: [
    BrevoMailProvider,
    DevRedirectMailProvider,
    LogMailProvider,
    {
      // Only the deployed API e-mails real people (see mail-delivery.util.ts).
      provide: MAIL_PROVIDER_TOKEN,
      inject: [
        ConfigService,
        BrevoMailProvider,
        DevRedirectMailProvider,
        LogMailProvider,
      ],
      useFactory: (
        config: ConfigService,
        brevo: BrevoMailProvider,
        redirect: DevRedirectMailProvider,
        log: LogMailProvider,
      ) => {
        const driver = config.get<string>("MAIL_DRIVER");
        const delivery = resolveMailDelivery({
          nodeEnv: config.get<string>("NODE_ENV"),
          driver,
          redirectTo: config.get<string>("MAIL_DEV_REDIRECT_TO"),
        });
        if (delivery === "log" && driver === "brevo") {
          new Logger(MailModule.name).warn(
            "Fora de produção: e-mails só no log (defina MAIL_DEV_REDIRECT_TO para recebê-los num endereço seu).",
          );
        }
        return { send: brevo, redirect, log }[delivery];
      },
    },
    PasswordRecoveryEmailService,
    UserOnboardingEmailService,
    PublicBudgetRequestNotificationEmailService,
    WorkflowFailureEmailService,
  ],
  exports: [
    MAIL_PROVIDER_TOKEN,
    PasswordRecoveryEmailService,
    UserOnboardingEmailService,
    PublicBudgetRequestNotificationEmailService,
    WorkflowFailureEmailService,
  ],
})
export class MailModule {}
