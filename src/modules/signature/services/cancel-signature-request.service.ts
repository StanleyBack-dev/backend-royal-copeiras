import { Injectable } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource } from "typeorm";
import { AppException } from "../../../common/exceptions/app-exception";
import { APP_ERRORS } from "../../../common/exceptions/app-errors.catalog";
import {
  CancelEnvelopesService,
  CancellationOutcome,
} from "./cancel-envelopes.service";
import { SignatureCancellationStoreService } from "./signature-cancellation-store.service";

/** Cancels one envelope on request of a user; the contract stays as it is. */
@Injectable()
export class CancelSignatureRequestService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly store: SignatureCancellationStoreService,
    private readonly envelopes: CancelEnvelopesService,
  ) {}

  async execute(requestId: string): Promise<CancellationOutcome> {
    const scheduled = await this.dataSource.transaction((manager) =>
      this.store.scheduleForEnvelope(manager, requestId),
    );

    const outcome = await this.envelopes.attempt(requestId);
    if (outcome === "alreadySigned") {
      await this.store.undo(scheduled);
      throw AppException.from(APP_ERRORS.signatures.alreadySigned, undefined);
    }

    return outcome;
  }
}
