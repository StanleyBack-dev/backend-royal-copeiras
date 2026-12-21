import { Inject, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { Not, Repository } from "typeorm";
import { AppException } from "../../../../common/exceptions/app-exception";
import { APP_ERRORS } from "../../../../common/exceptions/app-errors.catalog";
import { AuthPermission } from "../../../auth/enums/auth-permission.enum";
import { AuthorizationService } from "../../../auth/services/authorization.service";
import type { IMailProvider } from "../../../mails/contracts/mail-provider.contract";
import type { MailAddress } from "../../../mails/contracts/send-mail.command";
import { MAIL_PROVIDER_TOKEN } from "../../../mails/contracts/mail.tokens";
import { buildEventRosterEmail } from "../../../mails/templates/operations/event-roster-email.template";
import { maskEmail } from "../../../mails/utils/mask-email.util";
import { EventEntity } from "../../entities/event.entity";
import { EventRosterEntryEntity } from "../../entities/event-roster-entry.entity";
import { EventRosterStatus } from "../../enums/event-roster-status.enum";
import { SendEventRosterEmailInputDto } from "../../dtos/share/send-event-roster-email-input.dto";
import { SendEventRosterEmailResponseDto } from "../../dtos/share/send-event-roster-email-response.dto";
import {
  buildEventRosterShareContent,
  describePersonRoles,
} from "../../utils/build-event-roster-share-content.util";
import { EventStatus } from "../../enums/event-status.enum";

interface Recipient {
  address: MailAddress;
  idEmployees?: string;
}

/**
 * E-mails the pre-event list with the event details: one copy per listed
 * employee (with where they are listed) and per extra address.
 */
@Injectable()
export class SendEventRosterEmailService {
  private readonly logger = new Logger(SendEventRosterEmailService.name);

  constructor(
    @InjectRepository(EventEntity)
    private readonly eventsRepository: Repository<EventEntity>,
    @InjectRepository(EventRosterEntryEntity)
    private readonly rosterRepository: Repository<EventRosterEntryEntity>,
    private readonly authorizationService: AuthorizationService,
    @Inject(MAIL_PROVIDER_TOKEN)
    private readonly mailProvider: IMailProvider,
    private readonly configService: ConfigService,
  ) {}

  async execute(
    userId: string,
    input: SendEventRosterEmailInputDto,
  ): Promise<SendEventRosterEmailResponseDto> {
    await this.authorizationService.assertPermissionForUserId(
      userId,
      AuthPermission.MANAGE_BUDGETS,
    );

    const event = await this.eventsRepository.findOne({
      where: { idEvents: input.idEvents },
      relations: { budget: true, customer: true, lead: true },
    });
    if (!event) {
      throw AppException.from(APP_ERRORS.events.notFound, undefined);
    }
    if (event.status === EventStatus.CANCELED) {
      throw AppException.from(APP_ERRORS.events.rosterShareCanceled, undefined);
    }

    const entries = await this.rosterRepository.find({
      where: {
        idEvents: event.idEvents,
        status: Not(EventRosterStatus.DECLINED),
      },
      relations: { employee: true, budgetItem: { position: true } },
      order: { eventDateIndex: "ASC", createdAt: "ASC" },
    });
    if (entries.length === 0) {
      throw AppException.from(APP_ERRORS.events.rosterShareEmpty, undefined);
    }

    const content = buildEventRosterShareContent(event, entries);
    const { recipients, employeesWithoutEmail } = this.collectRecipients(
      entries,
      input,
    );
    if (recipients.length === 0) {
      throw AppException.from(
        APP_ERRORS.events.rosterShareNoRecipients,
        undefined,
      );
    }

    const failedEmails: string[] = [];
    for (const recipient of recipients) {
      const template = buildEventRosterEmail({
        ...content,
        recipientName: recipient.idEmployees
          ? recipient.address.name
          : undefined,
        recipientRoles: recipient.idEmployees
          ? describePersonRoles(content, recipient.idEmployees)
          : undefined,
      });
      try {
        await this.mailProvider.send({
          to: recipient.address,
          subject: template.subject,
          html: template.html,
          text: template.text,
          replyTo: this.buildReplyTo(),
        });
      } catch (error) {
        this.logger.warn(
          `Lista do evento ${event.idEvents} não enviada para ${maskEmail(recipient.address.email)}: ${(error as Error).message}`,
        );
        failedEmails.push(recipient.address.email);
      }
    }

    if (failedEmails.length === recipients.length) {
      throw AppException.from(
        APP_ERRORS.events.rosterShareSendFailed,
        undefined,
      );
    }

    const response = new SendEventRosterEmailResponseDto();
    response.idEvents = event.idEvents;
    response.sentCount = recipients.length - failedEmails.length;
    response.employeesWithoutEmail = employeesWithoutEmail;
    response.failedEmails = failedEmails;
    return response;
  }

  /** One recipient per address: an employee listed twice gets one e-mail. */
  private collectRecipients(
    entries: EventRosterEntryEntity[],
    input: SendEventRosterEmailInputDto,
  ): { recipients: Recipient[]; employeesWithoutEmail: string[] } {
    const byEmail = new Map<string, Recipient>();
    const withoutEmail = new Map<string, string>();

    if (input.includeEmployees) {
      for (const entry of entries) {
        const email = entry.employee?.email?.trim();
        if (!email) {
          withoutEmail.set(entry.idEmployees, entry.employee?.name ?? "");
          continue;
        }
        const key = email.toLowerCase();
        if (!byEmail.has(key)) {
          byEmail.set(key, {
            address: { email, name: entry.employee?.name },
            idEmployees: entry.idEmployees,
          });
        }
      }
    }

    for (const raw of input.extraEmails ?? []) {
      const email = raw.trim();
      const key = email.toLowerCase();
      if (email && !byEmail.has(key)) {
        byEmail.set(key, { address: { email } });
      }
    }

    return {
      recipients: [...byEmail.values()],
      employeesWithoutEmail: [...withoutEmail.values()].filter(Boolean),
    };
  }

  private buildReplyTo(): MailAddress | undefined {
    const email = this.configService.get<string>("MAIL_REPLY_TO_EMAIL");
    if (!email) return undefined;
    return {
      email,
      name:
        this.configService.get<string>("MAIL_REPLY_TO_NAME") ||
        this.configService.get<string>("MAIL_FROM_NAME") ||
        "Royal Copeiras",
    };
  }
}
