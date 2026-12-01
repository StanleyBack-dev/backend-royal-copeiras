import {
  ArgumentMetadata,
  Injectable,
  Logger,
  ValidationPipe,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ValidationError } from "class-validator";
import { AppException } from "../exceptions/app-exception";
import { APP_ERRORS } from "../exceptions/app-errors.catalog";

export enum InputValidationMode {
  REPORT = "report",
  ENFORCE = "enforce",
}

/** Which rules failed, by property path. Never the values (passwords). */
export function listViolations(
  errors: ValidationError[],
  parent = "",
): string[] {
  return errors.flatMap((error) => {
    const path = parent ? `${parent}.${error.property}` : error.property;

    return [
      ...Object.keys(error.constraints ?? {}).map((rule) => `${path}: ${rule}`),
      ...listViolations(error.children ?? [], path),
    ];
  });
}

/** Forms send an empty field as "": for the rules, it was not informed. */
export function withoutEmptyStrings(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) =>
      item === "" ? item : withoutEmptyStrings(item),
    );
  }

  if (typeof value !== "object" || value === null || value instanceof Date) {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value)
      .filter(([, item]) => item !== "")
      .map(([key, item]) => [key, withoutEmptyStrings(item)]),
  );
}

/**
 * Checks every input against the rules of its DTO. It only refuses (or, in
 * the report mode, logs): the value reaches the resolver untouched.
 */
@Injectable()
export class InputValidationPipe extends ValidationPipe {
  private readonly violationLogger = new Logger(InputValidationPipe.name);
  private readonly mode: InputValidationMode;

  constructor(config: ConfigService) {
    super({
      forbidUnknownValues: false,
      exceptionFactory: (errors) =>
        AppException.from(
          APP_ERRORS.validation.invalidInput,
          undefined,
          listViolations(errors),
        ),
    });
    this.mode =
      config.get<InputValidationMode>("INPUT_VALIDATION_MODE") ??
      InputValidationMode.REPORT;
  }

  async transform(value: unknown, metadata: ArgumentMetadata) {
    if (!metadata.metatype || !this.toValidate(metadata)) {
      return value;
    }

    try {
      await super.transform(withoutEmptyStrings(value), metadata);
    } catch (error) {
      if (this.mode === InputValidationMode.ENFORCE) {
        throw error;
      }

      const details =
        error instanceof AppException
          ? (error.getResponse() as { details?: string[] }).details
          : undefined;
      this.violationLogger.warn(
        `${metadata.metatype.name}: ${(details ?? ["unknown"]).join("; ")}`,
      );
    }

    return value;
  }
}
