import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { SendEventRosterEmailInputDto } from "../../dtos/share/send-event-roster-email-input.dto";

const idEvents = "8f0f5a9e-2c1d-4b7a-9f3e-1a2b3c4d5e6f";

async function errorsFor(extraEmails: string[]) {
  const dto = plainToInstance(SendEventRosterEmailInputDto, {
    idEvents,
    includeEmployees: true,
    extraEmails,
  });
  return (await validate(dto)).map((error) => error.property);
}

describe("SendEventRosterEmailInputDto", () => {
  it("accepts up to 10 valid addresses", async () => {
    const ten = Array.from({ length: 10 }, (_, i) => `p${i}@example.com`);
    expect(await errorsFor(ten)).toEqual([]);
  });

  it("refuses more than 10 or an invalid address", async () => {
    const eleven = Array.from({ length: 11 }, (_, i) => `p${i}@example.com`);
    expect(await errorsFor(eleven)).toEqual(["extraEmails"]);
    expect(await errorsFor(["nao-email"])).toEqual(["extraEmails"]);
  });
});
