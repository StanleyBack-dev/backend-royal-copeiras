import { Inject, Injectable } from "@nestjs/common";
import type { IMailProvider } from "../contracts/mail-provider.contract";
import { MAIL_PROVIDER_TOKEN } from "../contracts/mail.tokens";
import { buildWorkflowFailureEmail } from "../templates/operations/workflow-failure-email.template";

interface WorkflowFailureDetails {
  repository: string;
  workflow: string;
  job: string;
  branch: string;
  runUrl: string;
}

@Injectable()
export class WorkflowFailureEmailService {
  constructor(
    @Inject(MAIL_PROVIDER_TOKEN)
    private readonly mailProvider: IMailProvider,
  ) {}

  async send(
    to: { name: string; email: string },
    failure: WorkflowFailureDetails,
  ): Promise<void> {
    await this.mailProvider.send({
      to,
      ...buildWorkflowFailureEmail({ name: to.name, ...failure }),
    });
  }
}
