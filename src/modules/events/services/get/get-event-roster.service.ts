import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { AuthorizationService } from "../../../auth/services/authorization.service";
import { PageAccessKey } from "../../../auth/enums/page-access-key.enum";
import { AuthPermission } from "../../../auth/enums/auth-permission.enum";
import { AppException } from "../../../../common/exceptions/app-exception";
import { APP_ERRORS } from "../../../../common/exceptions/app-errors.catalog";
import { EventEntity } from "../../entities/event.entity";
import { EventRosterEntryEntity } from "../../entities/event-roster-entry.entity";
import { EventRosterEntryResponseDto } from "../../dtos/get/event-roster-entry-response.dto";
import { GetEventRosterResponseDto } from "../../dtos/get/get-event-roster-response.dto";

/**
 * The roster of one event. It is bounded by the event's staffing lines, so it
 * is returned whole instead of paged.
 */
@Injectable()
export class GetEventRosterService {
  constructor(
    @InjectRepository(EventEntity)
    private readonly eventsRepository: Repository<EventEntity>,
    @InjectRepository(EventRosterEntryEntity)
    private readonly rosterRepository: Repository<EventRosterEntryEntity>,
    private readonly authorizationService: AuthorizationService,
  ) {}

  async execute(
    userId: string,
    idEvents: string,
  ): Promise<GetEventRosterResponseDto> {
    await this.authorizationService.assertPageAccessForUserId(
      userId,
      PageAccessKey.EVENTS,
    );

    const exists = await this.eventsRepository.exists({ where: { idEvents } });
    if (!exists) {
      throw AppException.from(APP_ERRORS.events.notFound, undefined);
    }

    const entries = await this.rosterRepository.find({
      where: { idEvents },
      relations: { employee: true, budgetItem: { position: true } },
      order: {
        eventDateIndex: "ASC",
        budgetItem: { sortOrder: "ASC" },
        isReserve: "ASC",
        createdAt: "ASC",
      },
    });

    const includeContact =
      await this.authorizationService.hasPermissionForUserId(
        userId,
        AuthPermission.READ_EMPLOYEES,
      );

    const response = new GetEventRosterResponseDto();
    response.idEvents = idEvents;
    response.entries = entries.map((entry) =>
      EventRosterEntryResponseDto.fromEntity(entry, includeContact),
    );
    return response;
  }
}
