import { isDeployedEnv } from "../../../config/environment.util";

/** How e-mails leave this instance. */
export type MailDelivery = "send" | "redirect" | "log";

/**
 * Only the deployed API e-mails real people. Anywhere else Brevo is never used
 * for the real recipients: every message goes to MAIL_DEV_REDIRECT_TO when it
 * is set, or only to the log. A development database may hold real addresses
 * (a Neon branch starts as a copy of its parent).
 */
export function resolveMailDelivery(settings: {
  nodeEnv: string | undefined;
  driver: string | undefined;
  redirectTo: string | undefined;
}): MailDelivery {
  if (isDeployedEnv(settings.nodeEnv)) {
    return settings.driver === "log" ? "log" : "send";
  }
  if (settings.driver !== "brevo") {
    return "log";
  }
  return settings.redirectTo?.trim() ? "redirect" : "log";
}
