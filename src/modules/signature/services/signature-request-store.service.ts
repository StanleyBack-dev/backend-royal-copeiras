import { Injectable } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { randomUUID } from "crypto";
import { DataSource, EntityManager } from "typeorm";
import { AppException } from "../../../common/exceptions/app-exception";
import { APP_ERRORS } from "../../../common/exceptions/app-errors.catalog";
import {
  ABANDONED_REQUEST_MINUTES,
  MAX_ABANDONED_REQUEST_ATTEMPTS,
} from "../constants/signature-maintenance.constant";
import {
  SIGNATURE_PROVIDER_NAME,
  SIGNATURE_REQUEST_LEASE_SECONDS,
} from "../constants/signature-request.constant";
import { SignatureEntity } from "../entities/signature.entity";
import { SignatureRequestStep } from "../enums/signature-request-step.enum";
import {
  ClaimedSignatureRequest,
  SignatureRequestRecord,
} from "../interfaces/signature-request.interface";

type SignatureRow = Partial<
  Omit<SignatureEntity, "contract" | "user" | "signatureRequest">
>;

/**
 * Persistence of signature requests. Every write after the claim requires the
 * current lock token, so an execution that lost its lease stops instead of
 * overwriting the work of its successor.
 */
@Injectable()
export class SignatureRequestStoreService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /**
   * Opens the single active request of a contract, or takes over the one left
   * unfinished. Null means another execution is working on it right now.
   */
  async claim(
    idContracts: string,
    contentHash: string,
  ): Promise<ClaimedSignatureRequest | null> {
    const lockToken = randomUUID();
    const rows: SignatureRequestRecord[] = await this.dataSource.query(
      `
        INSERT INTO tb_signature_requests AS r (
          idtb_contracts, provider, content_hash, step,
          lock_token, locked_until
        ) VALUES (
          $1, $2, $3, '${SignatureRequestStep.STARTED}', $4,
          now() + make_interval(secs => $5)
        )
        ON CONFLICT (idtb_contracts) WHERE is_active DO UPDATE SET
          lock_token = EXCLUDED.lock_token,
          locked_until = EXCLUDED.locked_until,
          attempts = r.attempts + 1,
          updated_at = now()
        WHERE r.locked_until IS NULL OR r.locked_until < now()
        RETURNING
          r.idtb_signature_requests AS id,
          r.idtb_contracts AS "idContracts",
          r.content_hash AS "contentHash",
          r.step,
          r.envelope_id AS "envelopeId",
          r.signer_ids AS "signerIds"
      `,
      [
        idContracts,
        SIGNATURE_PROVIDER_NAME,
        contentHash,
        lockToken,
        SIGNATURE_REQUEST_LEASE_SECONDS,
      ],
    );

    return rows.length > 0 ? { ...rows[0], lockToken } : null;
  }

  /** Takes over a send that stopped after its document was uploaded. */
  async claimAbandoned(): Promise<ClaimedSignatureRequest | null> {
    const lockToken = randomUUID();
    const [rows]: [SignatureRequestRecord[], number] =
      await this.dataSource.query(
        `
          UPDATE tb_signature_requests AS r
          SET lock_token = $1,
              locked_until = now() + make_interval(secs => $2),
              attempts = r.attempts + 1,
              updated_at = now()
          WHERE r.idtb_signature_requests = (
            SELECT idtb_signature_requests FROM tb_signature_requests
            WHERE is_active
              AND step = '${SignatureRequestStep.DOCUMENT_UPLOADED}'
              AND envelope_id IS NOT NULL
              AND attempts < ${MAX_ABANDONED_REQUEST_ATTEMPTS}
              AND (locked_until IS NULL OR locked_until < now())
              AND updated_at < now() - make_interval(mins => ${ABANDONED_REQUEST_MINUTES})
            ORDER BY updated_at
            LIMIT 1
            FOR UPDATE SKIP LOCKED
          )
          RETURNING
            r.idtb_signature_requests AS id,
            r.idtb_contracts AS "idContracts",
            r.content_hash AS "contentHash",
            r.step,
            r.envelope_id AS "envelopeId",
            r.signer_ids AS "signerIds"
        `,
        [lockToken, SIGNATURE_REQUEST_LEASE_SECONDS],
      );

    return rows.length > 0 ? { ...rows[0], lockToken } : null;
  }

  /** Throws when another execution has taken the request over. */
  async assertOwned(
    manager: EntityManager,
    request: ClaimedSignatureRequest,
  ): Promise<void> {
    await this.update(manager, request, "step = step", []);
  }

  async saveSigners(
    request: ClaimedSignatureRequest,
    signerIds: string[],
  ): Promise<ClaimedSignatureRequest> {
    await this.update(this.dataSource.manager, request, "signer_ids = $3", [
      JSON.stringify(signerIds),
    ]);
    return { ...request, signerIds };
  }

  async saveDocument(
    request: ClaimedSignatureRequest,
    envelopeId: string,
  ): Promise<ClaimedSignatureRequest> {
    const step = SignatureRequestStep.DOCUMENT_UPLOADED;
    await this.update(
      this.dataSource.manager,
      request,
      "envelope_id = $3, step = $4",
      [envelopeId, step],
    );
    return { ...request, envelopeId, step };
  }

  /** Extends the lease right before a step that cannot be undone. */
  async renew(request: ClaimedSignatureRequest): Promise<void> {
    await this.update(this.dataSource.manager, request, "step = step", []);
  }

  /** Signatures and the end of the request are saved together or not at all. */
  async complete(
    request: ClaimedSignatureRequest,
    signatures: SignatureRow[],
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      // Contract first, then request: the order in which a cancellation locks
      // them. The other way around, the two could wait for each other.
      await manager.query(
        `SELECT 1 FROM tb_contracts WHERE idtb_contracts = $1 FOR KEY SHARE`,
        [request.idContracts],
      );
      await this.update(manager, request, "step = $3", [
        SignatureRequestStep.COMPLETED,
      ]);
      // A repeated save only refreshes the link data: status and dates belong
      // to the webhook.
      await manager
        .createQueryBuilder()
        .insert()
        .into(SignatureEntity)
        .values(
          signatures.map((item) => ({
            ...item,
            idSignatureRequests: request.id,
          })),
        )
        .orUpdate(
          ["signature_url", "provider_signer_id"],
          ["idtb_signature_requests", "signer_index"],
        )
        .execute();
    });
  }

  /** Ends the request, making room for a new one on the same contract. */
  async close(request: ClaimedSignatureRequest): Promise<void> {
    await this.update(
      this.dataSource.manager,
      request,
      "is_active = false",
      [],
    );
  }

  async release(request: ClaimedSignatureRequest): Promise<void> {
    await this.dataSource.query(
      `
        UPDATE tb_signature_requests
        SET lock_token = NULL, locked_until = NULL, updated_at = now()
        WHERE idtb_signature_requests = $1 AND lock_token = $2
      `,
      [request.id, request.lockToken],
    );
  }

  private async update(
    manager: EntityManager,
    request: ClaimedSignatureRequest,
    assignments: string,
    values: unknown[],
  ): Promise<void> {
    const [, affected]: [unknown[], number] = await manager.query(
      `
        UPDATE tb_signature_requests
        SET ${assignments},
            locked_until = now() + make_interval(secs => ${SIGNATURE_REQUEST_LEASE_SECONDS}),
            updated_at = now()
        WHERE idtb_signature_requests = $1 AND lock_token = $2 AND is_active
      `,
      [request.id, request.lockToken, ...values],
    );

    if (affected === 0) {
      throw AppException.from(
        APP_ERRORS.signatures.requestInProgress,
        undefined,
      );
    }
  }
}
