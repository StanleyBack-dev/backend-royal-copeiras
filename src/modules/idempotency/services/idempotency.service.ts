import { Injectable, Logger } from "@nestjs/common";
import { AppException } from "../../../common/exceptions/app-exception";
import { APP_ERRORS } from "../../../common/exceptions/app-errors.catalog";
import { IdempotencyKeyStatus } from "../enums/idempotency-key-status.enum";
import {
  IdempotencyClaim,
  IdempotencyKeyIdentity,
  IdempotentOperation,
} from "../interfaces/idempotency.interface";
import { buildRequestFingerprint } from "../utils/build-request-fingerprint.util";
import { IdempotencyKeyStoreService } from "./idempotency-key-store.service";

@Injectable()
export class IdempotencyService {
  private readonly logger = new Logger(IdempotencyService.name);

  constructor(private readonly store: IdempotencyKeyStoreService) {}

  /**
   * Never runs the handler twice at the same time for one key, and answers
   * repeated calls with the stored result. A failed execution leaves the key
   * free to be retried, so handlers must tolerate running again.
   */
  async execute<T>(
    operation: IdempotentOperation,
    handler: () => Promise<T>,
  ): Promise<T> {
    if (!operation.key) {
      // Clients deployed before the header existed still call without it.
      this.logger.warn(`Request without Idempotency-Key: ${operation.scope}`);
      return handler();
    }

    const identity: IdempotencyKeyIdentity = {
      userId: operation.userId,
      scope: operation.scope,
      key: operation.key,
      fingerprint: buildRequestFingerprint(operation.payload),
    };

    const claim = await this.store.claim(identity);

    return claim
      ? this.run(identity, claim, handler)
      : this.replay<T>(identity);
  }

  private async run<T>(
    identity: IdempotencyKeyIdentity,
    claim: IdempotencyClaim,
    handler: () => Promise<T>,
  ): Promise<T> {
    let result: T;

    try {
      result = await handler();
    } catch (error) {
      await this.settle(identity, () => this.store.fail(claim));
      throw error;
    }

    await this.settle(identity, () => this.store.complete(claim, result));
    return result;
  }

  private async replay<T>(identity: IdempotencyKeyIdentity): Promise<T> {
    const record = await this.store.find(identity);

    if (record && record.fingerprint !== identity.fingerprint) {
      throw AppException.from(APP_ERRORS.idempotency.keyReused, undefined);
    }

    if (record?.status === IdempotencyKeyStatus.COMPLETED) {
      this.logger.log(`Replaying stored result: ${identity.scope}`);
      return record.response as T;
    }

    throw AppException.from(
      APP_ERRORS.idempotency.requestInProgress,
      undefined,
    );
  }

  /**
   * Bookkeeping must never replace the outcome of the operation itself. If it
   * cannot be written, the lease expires and the key becomes free again.
   */
  private async settle(
    identity: IdempotencyKeyIdentity,
    write: () => Promise<boolean>,
  ): Promise<void> {
    try {
      if (!(await write())) {
        this.logger.warn(`Key was taken over meanwhile: ${identity.scope}`);
      }
    } catch (error) {
      this.logger.error(
        `Could not store the outcome of ${identity.scope}`,
        (error as Error)?.stack,
      );
    }
  }
}
