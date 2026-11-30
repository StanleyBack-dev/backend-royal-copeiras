import { Inject, Injectable, Logger } from "@nestjs/common";
import { EntityManager } from "typeorm";
import { AppException } from "../../../common/exceptions/app-exception";
import { APP_ERRORS } from "../../../common/exceptions/app-errors.catalog";
import type { ISignatureProvider } from "../contracts/signature-provider.contract";
import { SIGNATURE_PROVIDER_TOKEN } from "../contracts/signature.tokens";
import { JobReport } from "../interfaces/signature-maintenance.interface";
import { runJob } from "../utils/run-job.util";
import { SignatureCancellationStoreService } from "./signature-cancellation-store.service";

/** "scheduled": not cancelled yet, the routine keeps trying. */
export type CancellationOutcome =
  | "cancelled"
  | "scheduled"
  | "alreadySigned"
  | "gaveUp";

export function isAlreadySigned(error: unknown): boolean {
  if (!(error instanceof AppException)) {
    return false;
  }

  const { code } = error.getResponse() as { code?: string };
  return code === APP_ERRORS.signatures.alreadySigned.code;
}

@Injectable()
export class CancelEnvelopesService {
  private readonly logger = new Logger(CancelEnvelopesService.name);

  constructor(
    @Inject(SIGNATURE_PROVIDER_TOKEN)
    private readonly signatureProvider: ISignatureProvider,
    private readonly store: SignatureCancellationStoreService,
  ) {}

  /** To be called in the transaction that makes the envelopes unwanted. */
  async scheduleForContract(
    manager: EntityManager,
    idContracts: string,
  ): Promise<string[]> {
    return this.store.scheduleForContract(manager, idContracts);
  }

  async scheduleForEnvelope(
    manager: EntityManager,
    envelopeId: string,
  ): Promise<void> {
    await this.store.scheduleForEnvelope(manager, envelopeId);
  }

  /** Right after the commit. Never throws: the decision is already saved. */
  async attemptAll(envelopeIds: string[]): Promise<void> {
    for (const envelopeId of envelopeIds) {
      await this.attempt(envelopeId);
    }
  }

  async attempt(envelopeId: string): Promise<CancellationOutcome> {
    try {
      await this.store.claim(envelopeId);
      return await this.cancel(envelopeId);
    } catch (error) {
      this.logger.error(
        `Cancellation of envelope ${envelopeId} left for the routine`,
        (error as Error | undefined)?.stack,
      );
      return "scheduled";
    }
  }

  async processDue(): Promise<JobReport> {
    return runJob(
      () => this.store.claimNext(),
      async (envelopeId) => {
        const outcome = await this.cancel(envelopeId);
        if (outcome === "cancelled") return "done";
        return outcome === "scheduled" ? "failed" : "gaveUp";
      },
    );
  }

  private async cancel(envelopeId: string): Promise<CancellationOutcome> {
    try {
      await this.signatureProvider.cancelRequest(envelopeId);
    } catch (error) {
      const alreadySigned = isAlreadySigned(error);
      const gaveUp = await this.store.recordFailure(
        envelopeId,
        error,
        alreadySigned,
      );
      this.logger.error(
        `Envelope ${envelopeId} was not cancelled (${alreadySigned ? "already signed" : "provider failure"}${gaveUp ? ", giving up" : ""})`,
      );

      if (alreadySigned) return "alreadySigned";
      return gaveUp ? "gaveUp" : "scheduled";
    }

    await this.store.complete(envelopeId);
    return "cancelled";
  }
}
