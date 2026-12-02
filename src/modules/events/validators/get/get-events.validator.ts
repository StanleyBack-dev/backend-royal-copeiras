import {
  Between,
  FindOptionsWhere,
  LessThanOrEqual,
  MoreThanOrEqual,
  Raw,
  Repository,
} from "typeorm";
import { AppException } from "../../../../common/exceptions/app-exception";
import { APP_ERRORS } from "../../../../common/exceptions/app-errors.catalog";
import {
  calculateHasNextPage,
  calculateTotalPages,
  resolvePagination,
} from "../../../../common/responses/helpers/pagination.helper";
import { PaginatedResult } from "../../../../common/responses/interfaces/response.interface";
import { EventEntity } from "../../entities/event.entity";
import { GetEventsInputDto } from "../../dtos/get/get-events-input.dto";

const TIME_ZONE = "America/Sao_Paulo";

/** Today in the company's time zone (YYYY-MM-DD). */
function todayIso(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(
    new Date(),
  );
}

interface EventDayRange {
  from?: string;
  to?: string;
}

/**
 * The budget has one event day (YYYY-MM-DD) inside every bound given: from
 * today on when upcoming, and inside the chosen period.
 */
function hasEventDay(upcoming: boolean, range: EventDayRange) {
  const bounds = [
    upcoming ? "event_day >= :today" : null,
    range.from ? "event_day >= :from" : null,
    range.to ? "event_day <= :to" : null,
  ].filter(Boolean);

  if (bounds.length === 0) return undefined;

  return Raw(
    (alias) =>
      `EXISTS (SELECT 1 FROM unnest(${alias}) AS event_day WHERE ${bounds.join(" AND ")})`,
    { today: todayIso(), from: range.from, to: range.to },
  );
}

export class GetEventsValidator {
  static async validateAndFetchRecords(
    input: GetEventsInputDto,
    repository: Repository<EventEntity>,
  ): Promise<PaginatedResult<EventEntity>> {
    if (input.idEvents) {
      const record = await repository.findOne({
        where: { idEvents: input.idEvents },
        relations: {
          contract: true,
          budget: { items: true },
          lead: true,
          customer: true,
          assignments: { budgetItem: true, employee: true },
        },
      });

      if (!record) {
        throw AppException.from(APP_ERRORS.events.notFound, undefined);
      }

      return {
        items: [record],
        total: 1,
        currentPage: 1,
        limit: 1,
        totalPages: 1,
        hasNextPage: false,
      };
    }

    const where: FindOptionsWhere<EventEntity> = {};

    if (input.idContracts) {
      where.idContracts = input.idContracts;
    }

    if (input.idCustomers) {
      where.idCustomers = input.idCustomers;
    }

    if (input.status) {
      where.status = input.status;
    }

    if (input.startDate && input.endDate) {
      where.createdAt = Between(
        new Date(input.startDate),
        new Date(input.endDate),
      );
    } else if (input.startDate) {
      where.createdAt = MoreThanOrEqual(new Date(input.startDate));
    } else if (input.endDate) {
      where.createdAt = LessThanOrEqual(new Date(input.endDate));
    }

    const eventDay = hasEventDay(Boolean(input.upcoming), {
      from: input.eventDateFrom,
      to: input.eventDateTo,
    });
    if (eventDay) {
      where.budget = { eventDates: eventDay };
    }
    // A period is read from its first day on, like the upcoming ones.
    const nearestFirst = Boolean(
      input.upcoming || input.eventDateFrom || input.eventDateTo,
    );

    const { page, limit, skip } = resolvePagination(input.page, input.limit);

    const [records, total] = await repository.findAndCount({
      where,
      relations: {
        contract: true,
        budget: { items: true },
        lead: true,
        customer: true,
        assignments: { budgetItem: true, employee: true },
      },
      order: {
        budget: { eventDates: nearestFirst ? "ASC" : "DESC" },
        createdAt: "DESC",
      },
      skip,
      take: limit,
    });

    return {
      items: records,
      total,
      currentPage: page,
      limit,
      totalPages: calculateTotalPages(limit, total),
      hasNextPage: calculateHasNextPage(page, limit, total),
    };
  }
}
