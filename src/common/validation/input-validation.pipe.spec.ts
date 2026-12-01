import { ArgumentMetadata, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Type } from "class-transformer";
import { IsEmail, IsOptional, Max, ValidateNested } from "class-validator";
import { AppException } from "../exceptions/app-exception";
import {
  InputValidationMode,
  InputValidationPipe,
} from "./input-validation.pipe";
import { IsUUID } from "./is-uuid.decorator";

class ItemDto {
  @IsUUID()
  id!: string;
}

class InputDto {
  @IsOptional()
  @IsEmail()
  email?: string;

  @Max(100)
  limit: number = 10;

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => ItemDto)
  items?: ItemDto[];
}

const metadata: ArgumentMetadata = { type: "body", metatype: InputDto };

function makePipe(mode?: InputValidationMode) {
  return new InputValidationPipe({
    get: () => mode,
  } as unknown as ConfigService);
}

describe("InputValidationPipe", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("should hand the same value over, with its empty fields", async () => {
    const input = {
      email: "",
      // Like the ids of `md5(...)::uuid`: not of any known version.
      items: [{ id: "0cc175b9-c0f1-06b6-31c3-99e269772661" }],
    };

    await expect(
      makePipe(InputValidationMode.ENFORCE).transform(input, metadata),
    ).resolves.toBe(input);
  });

  it("should refuse and tell the rules, never the values", async () => {
    const input = { email: "secret", limit: 500, items: [{ id: "x" }] };

    const error = await makePipe(InputValidationMode.ENFORCE)
      .transform(input, metadata)
      .catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(AppException);
    const response = (error as AppException).getResponse();
    expect(response).toMatchObject({
      code: "VALIDATION_INVALID_INPUT",
      details: expect.arrayContaining([
        "email: isEmail",
        "limit: max",
        "items.0.id: matches",
      ]),
    });
    expect(JSON.stringify(response)).not.toContain("secret");
  });

  it("should only log by default", async () => {
    const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation();
    const input = { limit: 500 };

    await expect(makePipe().transform(input, metadata)).resolves.toBe(input);
    expect(warn).toHaveBeenCalledWith("InputDto: limit: max");
  });

  it("should leave the values of custom decorators alone", async () => {
    const request: Record<string, unknown> = {};
    request.self = request;

    await expect(
      makePipe(InputValidationMode.ENFORCE).transform(request, {
        type: "custom",
        metatype: InputDto,
      }),
    ).resolves.toBe(request);
  });
});
