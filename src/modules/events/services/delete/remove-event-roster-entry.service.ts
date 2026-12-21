import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { AuthorizationService } from "../../../auth/services/authorization.service";
import { AuthPermission } from "../../../auth/enums/auth-permission.enum";
import { EventRosterEntryEntity } from "../../entities/event-roster-entry.entity";
import { assertEventAcceptsStaffing } from "../../validators/staffing/event-staffing.rules";
import { loadRosterEntryOrFail } from "../internal/event-roster-entry-loader";

@Injectable()
export class RemoveEventRosterEntryService {
  constructor(
    @InjectRepository(EventRosterEntryEntity)
    private readonly rosterRepository: Repository<EventRosterEntryEntity>,
    private readonly authorizationService: AuthorizationService,
  ) {}

  async execute(userId: string, idEventRosterEntries: string): Promise<void> {
    await this.authorizationService.assertPermissionForUserId(
      userId,
      AuthPermission.MANAGE_BUDGETS,
    );

    const entry = await loadRosterEntryOrFail(
      this.rosterRepository,
      idEventRosterEntries,
    );
    assertEventAcceptsStaffing(entry.event);

    await this.rosterRepository.delete({ idEventRosterEntries });
  }
}
