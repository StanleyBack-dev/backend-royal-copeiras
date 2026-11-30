import { Injectable, Logger } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource } from "typeorm";
import { ContractStatus } from "../../contracts/enums/contract-status.enum";
import {
  RECONCILE_INTERVAL_MINUTES,
  RECONCILE_MIN_AGE_MINUTES,
} from "../constants/signature-maintenance.constant";
import { SignatureStatus } from "../enums/signature-status.enum";
import { JobReport } from "../interfaces/signature-maintenance.interface";
import { runJob } from "../utils/run-job.util";
import { ReconcileEnvelopeService } from "./reconcile-envelope.service";

@Injectable()
export class ReconcileEnvelopesService {
  private readonly logger = new Logger(ReconcileEnvelopesService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly envelope: ReconcileEnvelopeService,
  ) {}

  async processDue(): Promise<JobReport> {
    return runJob(
      () => this.claimNext(),
      async (envelopeId) => {
        try {
          await this.envelope.execute(envelopeId);
          return "done";
        } catch (error) {
          this.logger.error(
            `Envelope ${envelopeId} could not be reconciled`,
            (error as Error | undefined)?.stack,
          );
          return "failed";
        }
      },
    );
  }

  /**
   * The current envelope of each contract still waiting for it, longest
   * unchecked first. Marked before it is asked, so one that always fails does
   * not hold the others back.
   */
  private async claimNext(): Promise<string | null> {
    const [rows]: [Array<{ envelopeId: string }>, number] =
      await this.dataSource.query(
        `
          UPDATE tb_signatures
          SET reconciled_at = now()
          WHERE envelope_id = (
            SELECT latest.envelope_id
            FROM (
              SELECT DISTINCT ON (s.idtb_contracts)
                s.envelope_id, s.reconciled_at, s.created_at, c.status
              FROM tb_signatures s
              JOIN tb_contracts c USING (idtb_contracts)
              WHERE c.status IN ('${ContractStatus.GENERATED}', '${ContractStatus.PENDING_SIGNATURE}')
              ORDER BY s.idtb_contracts, s.created_at DESC
            ) AS latest
            WHERE latest.created_at < now() - make_interval(mins => ${RECONCILE_MIN_AGE_MINUTES})
              AND (
                latest.reconciled_at IS NULL
                OR latest.reconciled_at < now() - make_interval(mins => ${RECONCILE_INTERVAL_MINUTES})
              )
              AND (
                EXISTS (
                  SELECT 1 FROM tb_signatures AS open
                  WHERE open.envelope_id = latest.envelope_id
                    AND open.status = '${SignatureStatus.PENDING}'
                )
                OR (
                  latest.status = '${ContractStatus.PENDING_SIGNATURE}'
                  AND NOT EXISTS (
                    SELECT 1 FROM tb_signatures AS other
                    WHERE other.envelope_id = latest.envelope_id
                      AND other.status <> '${SignatureStatus.SIGNED}'
                  )
                )
              )
              AND NOT EXISTS (
                SELECT 1 FROM tb_signature_cancellations AS x
                WHERE x.envelope_id = latest.envelope_id
              )
            ORDER BY latest.reconciled_at NULLS FIRST, latest.created_at
            LIMIT 1
          )
          RETURNING envelope_id AS "envelopeId"
        `,
      );

    return rows[0]?.envelopeId ?? null;
  }
}
