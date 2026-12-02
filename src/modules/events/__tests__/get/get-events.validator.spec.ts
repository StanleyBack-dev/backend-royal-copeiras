import { FindOperator, Repository } from "typeorm";
import { EventEntity } from "../../entities/event.entity";
import { GetEventsValidator } from "../../validators/get/get-events.validator";
import { GetEventsInputDto } from "../../dtos/get/get-events-input.dto";

describe("GetEventsValidator", () => {
  const fetch = async (input: Partial<GetEventsInputDto>) => {
    const findAndCount = jest.fn().mockResolvedValue([[], 0]);
    await GetEventsValidator.validateAndFetchRecords(
      input as GetEventsInputDto,
      { findAndCount } as unknown as Repository<EventEntity>,
    );
    const [options] = findAndCount.mock.calls[0] as [
      {
        where: { budget?: { eventDates: FindOperator<unknown> } };
        order: { budget: { eventDates: string } };
      },
    ];
    const operator = options.where.budget?.eventDates;

    return {
      sql: operator?.getSql?.("days"),
      parameters: operator?.objectLiteralParameters,
      order: options.order.budget.eventDates,
    };
  };

  it("keeps an event with a day inside the chosen period", async () => {
    const { sql, parameters, order } = await fetch({
      eventDateFrom: "2026-12-01",
      eventDateTo: "2026-12-31",
    });

    expect(sql).toBe(
      "EXISTS (SELECT 1 FROM unnest(days) AS event_day WHERE event_day >= :from AND event_day <= :to)",
    );
    expect(parameters).toMatchObject({ from: "2026-12-01", to: "2026-12-31" });
    expect(order).toBe("ASC");
  });

  it("joins the period with the upcoming days", async () => {
    const { sql } = await fetch({ upcoming: true, eventDateTo: "2026-12-31" });

    expect(sql).toContain("event_day >= :today AND event_day <= :to");
  });

  it("does not filter the days without a period", async () => {
    const { sql, order } = await fetch({});

    expect(sql).toBeUndefined();
    expect(order).toBe("DESC");
  });
});
