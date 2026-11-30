import { ConfigService } from "@nestjs/config";
import { BrevoMailProvider } from "../providers/brevo-mail.provider";
import { DevRedirectMailProvider } from "../providers/dev-redirect-mail.provider";
import { resolveMailDelivery } from "../utils/mail-delivery.util";
import { maskEmail } from "../utils/mask-email.util";

const redirectTo = "dev@example.com";

describe("Mail delivery", () => {
  it.each([
    // Deployed: real people, as before the driver existed.
    ["production", undefined, undefined, "send"],
    ["production", "brevo", redirectTo, "send"],
    ["beta", undefined, undefined, "send"],
    ["production", "log", undefined, "log"],
    // Anywhere else: never.
    ["development", undefined, redirectTo, "log"],
    ["development", "log", redirectTo, "log"],
    ["development", "brevo", undefined, "log"],
    ["development", "brevo", "  ", "log"],
    ["test", "brevo", undefined, "log"],
    [undefined, "brevo", undefined, "log"],
    ["development", "brevo", redirectTo, "redirect"],
  ])("%s, driver %s, redirect %s: %s", (nodeEnv, driver, to, expected) => {
    expect(resolveMailDelivery({ nodeEnv, driver, redirectTo: to })).toBe(
      expected,
    );
  });

  it("redirects everything to the developer, replies included", async () => {
    const send = jest.fn();
    await new DevRedirectMailProvider(
      { get: () => redirectTo } as unknown as ConfigService,
      { send } as unknown as BrevoMailProvider,
    ).send({
      to: { email: "client@example.org", name: "Client" },
      replyTo: { email: "sales@example.org" },
      subject: "Proposal",
      html: "<p></p>",
    });

    const [command] = send.mock.calls[0];
    expect(command).toMatchObject({
      to: { email: redirectTo },
      subject: "[DEV → c***@example.org] Proposal",
      replyTo: undefined,
    });
    expect(JSON.stringify(command)).not.toContain("client@example.org");
  });

  it("masks e-mails", () => {
    expect(maskEmail("maria@example.com")).toBe("m***@example.com");
    expect(maskEmail("invalid")).toBe("***");
  });
});
