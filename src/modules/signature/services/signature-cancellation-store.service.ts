import { Injectable } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource, EntityManager } from "typeorm";
import { MAX_CANCELLATION_ATTEMPTS } from "../constants/signature-maintenance.constant";
import { CancellationStatus } from "../enums/cancellation-status.enum";
import { SignatureStatus } from "../enums/signature-status.enum";
import { retryDelaySql } from "../utils/retry-delay.util";

const MAX_ERROR_LENGTH = 1000;

export interface ScheduledCancellation {
  envelopeId: string;
  /** False when it had already been decided before. */
  isNew: boolean;
  closedRequestId?: string;
}

/**
 * The decision to cancel an envelope is saved together with what caused it
 * (an outbox), and carried out at the provider afterwards, as many times as it
 * takes. From that moment on the envelope no longer speaks for its contract.
 */
@Injectable()
export class SignatureCancellationStoreService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /** Everything the contract still has open at the provider. */
  async scheduleForContract(
    manager: EntityManager,
    idContracts: string,
  ): Promise<string[]> {
    const rows: Array<{ envelopeId: string }> = await manager.query(
      `
        SELECT envelope_id AS "envelopeId" FROM tb_signatures
        WHERE idtb_contracts = $1 AND status = '${SignatureStatus.PENDING}'
        UNION
        SELECT envelope_id FROM tb_signature_requests
        WHERE idtb_contracts = $1 AND is_active AND step <> 'COMPLETED'
          AND envelope_id IS NOT NULL
      `,
      [idContracts],
    );
    // Whoever is sending right now loses its request and stops.
    await manager.query(
      `
        UPDATE tb_signature_requests SET is_active = false, updated_at = now()
        WHERE idtb_contracts = $1 AND is_active
      `,
      [idContracts],
    );

    const envelopeIds = rows.map((row) => row.envelopeId);
    for (const envelopeId of envelopeIds) {
      await this.insert(manager, envelopeId);
    }
    return envelopeIds;
  }

  async scheduleForEnvelope(
    manager: EntityManager,
    envelopeId: string,
  ): Promise<ScheduledCancellation> {
    const [closed]: [Array<{ id: string }>, number] = await manager.query(
      `
        UPDATE tb_signature_requests SET is_active = false, updated_at = now()
        WHERE envelope_id = $1 AND is_active
        RETURNING idtb_signature_requests AS id
      `,
      [envelopeId],
    );

    return {
      envelopeId,
      isNew: await this.insert(manager, envelopeId),
      closedRequestId: closed[0]?.id,
    };
  }

  /** Takes the attempt, so that two executions do not run it side by side. */
  async claimNext(): Promise<string | null> {
    const [rows]: [Array<{ envelopeId: string }>, number] =
      await this.dataSource.query(
        `
          UPDATE tb_signature_cancellations AS c
          SET attempts = c.attempts + 1,
              next_attempt_at = now() + ${retryDelaySql("c.attempts + 1")},
              updated_at = now()
          WHERE c.idtb_signature_cancellations = (
            SELECT idtb_signature_cancellations FROM tb_signature_cancellations
            WHERE status = '${CancellationStatus.PENDING}'
              AND next_attempt_at <= now()
            ORDER BY next_attempt_at
            LIMIT 1
            FOR UPDATE SKIP LOCKED
          )
          RETURNING c.envelope_id AS "envelopeId"
        `,
      );

    return rows[0]?.envelopeId ?? null;
  }

  async claim(envelopeId: string): Promise<void> {
    await this.dataSource.query(
      `
        UPDATE tb_signature_cancellations AS c
        SET attempts = c.attempts + 1,
            next_attempt_at = now() + ${retryDelaySql("c.attempts + 1")},
            updated_at = now()
        WHERE c.envelope_id = $1 AND c.status = '${CancellationStatus.PENDING}'
      `,
      [envelopeId],
    );
  }

  /** Who already signed keeps the record of it. */
  async complete(envelopeId: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `
          UPDATE tb_signature_cancellations
          SET status = '${CancellationStatus.DONE}', done_at = now(),
              last_error = NULL, updated_at = now()
          WHERE envelope_id = $1
        `,
        [envelopeId],
      );
      await manager.query(
        `
          UPDATE tb_signatures
          SET status = '${SignatureStatus.CANCELLED}', updated_at = now()
          WHERE envelope_id = $1 AND status = '${SignatureStatus.PENDING}'
        `,
        [envelopeId],
      );
    });
  }

  /** Keeps it for the next attempt; true when there will be none. */
  async recordFailure(
    envelopeId: string,
    error: unknown,
    isFinal: boolean,
  ): Promise<boolean> {
    const message = error instanceof Error ? error.message : String(error);
    const [rows]: [Array<{ status: CancellationStatus }>, number] =
      await this.dataSource.query(
        `
          UPDATE tb_signature_cancellations
          SET last_error = $2, updated_at = now(),
              status = CASE WHEN $3 OR attempts >= ${MAX_CANCELLATION_ATTEMPTS}
                THEN '${CancellationStatus.FAILED}' ELSE status END
          WHERE envelope_id = $1 AND status = '${CancellationStatus.PENDING}'
          RETURNING status
        `,
        [envelopeId, message.slice(0, MAX_ERROR_LENGTH), isFinal],
      );

    return rows[0]?.status === CancellationStatus.FAILED;
  }

  /**
   * The envelope could not be cancelled and goes back to being valid. Only what
   * this decision changed: an earlier one, of the contract, still stands.
   */
  async undo(scheduled: ScheduledCancellation): Promise<void> {
    if (!scheduled.isNew) {
      return;
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `DELETE FROM tb_signature_cancellations WHERE envelope_id = $1`,
        [scheduled.envelopeId],
      );
      await manager.query(
        `
          UPDATE tb_signature_requests AS r
          SET is_active = true, updated_at = now()
          WHERE r.idtb_signature_requests = $1 AND NOT EXISTS (
            SELECT 1 FROM tb_signature_requests AS other
            WHERE other.idtb_contracts = r.idtb_contracts AND other.is_active
          )
        `,
        [scheduled.closedRequestId ?? null],
      );
    });
  }

  private async insert(
    manager: EntityManager,
    envelopeId: string,
  ): Promise<boolean> {
    const rows: unknown[] = await manager.query(
      `
        INSERT INTO tb_signature_cancellations (envelope_id) VALUES ($1)
        ON CONFLICT (envelope_id) DO NOTHING
        RETURNING 1
      `,
      [envelopeId],
    );

    return rows.length > 0;
  }
}
