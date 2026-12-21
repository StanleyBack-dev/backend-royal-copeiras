import { Repository } from "typeorm";
import { AppException } from "../../../../common/exceptions/app-exception";
import { APP_ERRORS } from "../../../../common/exceptions/app-errors.catalog";
import { EventRosterEntryEntity } from "../../entities/event-roster-entry.entity";

/** Loads a roster entry with what its response and rules need, or fails. */
export async function loadRosterEntryOrFail(
  rosterRepository: Repository<EventRosterEntryEntity>,
  idEventRosterEntries: string,
): Promise<EventRosterEntryEntity> {
  const entry = await rosterRepository.findOne({
    where: { idEventRosterEntries },
    relations: { event: true, employee: true, budgetItem: { position: true } },
  });

  if (!entry) {
    throw AppException.from(APP_ERRORS.events.rosterEntryNotFound, undefined);
  }

  return entry;
}
