import { Injectable } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { randomUUID } from "crypto";
import { DataSource } from "typeorm";
import {
  IDEMPOTENCY_KEY_TTL_SECONDS,
  IDEMPOTENCY_LEASE_SECONDS,
} from "../constants/idempotency.constant";
import { IdempotencyKeyStatus } from "../enums/idempotency-key-status.enum";
import {
  IdempotencyClaim,
  IdempotencyKeyIdentity,
  IdempotencyKeyRecord,
} from "../interfaces/idempotency.interface";

/**
 * Persistence of idempotency keys. Every time comparison uses the database
 * clock, so instances with skewed clocks still agree on who owns a key.
 */
@Injectable()
export class IdempotencyKeyStoreService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /**
   * Takes ownership of the key in a single atomic statement: of any number of
   * concurrent callers, exactly one gets a claim back. A key can be taken when
   * it is new, finished and expired, failed, or left behind by a crash.
   */
  async claim(
    identity: IdempotencyKeyIdentity,
  ): Promise<IdempotencyClaim | null> {
    const lockToken = randomUUID();
    const rows: Array<{ id: string }> = await this.dataSource.query(
      `
        INSERT INTO tb_idempotency_keys AS k (
          idtb_users, scope, idempotency_key, request_fingerprint,
          status, lock_token, locked_until, expires_at
        ) VALUES (
          $1, $2, $3, $4, '${IdempotencyKeyStatus.PROCESSING}', $5,
          now() + make_interval(secs => $6),
          now() + make_interval(secs => $7)
        )
        ON CONFLICT (idtb_users, scope, idempotency_key) DO UPDATE SET
          request_fingerprint = EXCLUDED.request_fingerprint,
          status = EXCLUDED.status,
          response_body = NULL,
          lock_token = EXCLUDED.lock_token,
          locked_until = EXCLUDED.locked_until,
          expires_at = EXCLUDED.expires_at,
          attempts = k.attempts + 1,
          updated_at = now()
        WHERE (
            k.status <> '${IdempotencyKeyStatus.PROCESSING}'
            AND k.expires_at < now()
          )
          OR (
            k.request_fingerprint = EXCLUDED.request_fingerprint
            AND (
              k.status = '${IdempotencyKeyStatus.FAILED}'
              OR (
                k.status = '${IdempotencyKeyStatus.PROCESSING}'
                AND k.locked_until < now()
              )
            )
          )
        RETURNING k.idtb_idempotency_keys AS id
      `,
      [
        identity.userId,
        identity.scope,
        identity.key,
        identity.fingerprint,
        lockToken,
        IDEMPOTENCY_LEASE_SECONDS,
        IDEMPOTENCY_KEY_TTL_SECONDS,
      ],
    );

    return rows.length > 0 ? { id: rows[0].id, lockToken } : null;
  }

  async find(
    identity: IdempotencyKeyIdentity,
  ): Promise<IdempotencyKeyRecord | null> {
    const rows: IdempotencyKeyRecord[] = await this.dataSource.query(
      `
        SELECT
          idtb_idempotency_keys AS id,
          status,
          request_fingerprint AS fingerprint,
          response_body AS response
        FROM tb_idempotency_keys
        WHERE idtb_users = $1 AND scope = $2 AND idempotency_key = $3
      `,
      [identity.userId, identity.scope, identity.key],
    );

    return rows[0] ?? null;
  }

  /** Returns false when another execution has taken the key over meanwhile. */
  async complete(claim: IdempotencyClaim, response: unknown): Promise<boolean> {
    return this.finish(claim, IdempotencyKeyStatus.COMPLETED, response);
  }

  async fail(claim: IdempotencyClaim): Promise<boolean> {
    return this.finish(claim, IdempotencyKeyStatus.FAILED, null);
  }

  /** Keys that could already be taken again: keeping them changes nothing. */
  async purgeExpired(): Promise<number> {
    const [, removed]: [unknown[], number] = await this.dataSource.query(
      `
        DELETE FROM tb_idempotency_keys
        WHERE expires_at < now()
          AND (
            status <> '${IdempotencyKeyStatus.PROCESSING}'
            OR locked_until < now()
          )
      `,
    );

    return removed;
  }

  private async finish(
    claim: IdempotencyClaim,
    status: IdempotencyKeyStatus,
    response: unknown,
  ): Promise<boolean> {
    const [, affected]: [unknown[], number] = await this.dataSource.query(
      `
        UPDATE tb_idempotency_keys
        SET status = $3,
            response_body = $4::jsonb,
            lock_token = NULL,
            locked_until = NULL,
            updated_at = now()
        WHERE idtb_idempotency_keys = $1 AND lock_token = $2
      `,
      [claim.id, claim.lockToken, status, JSON.stringify(response ?? null)],
    );

    return affected > 0;
  }
}
