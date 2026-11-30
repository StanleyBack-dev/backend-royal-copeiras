import { Inject, Injectable, Logger } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource } from "typeorm";
import type { ISignatureProvider } from "../contracts/signature-provider.contract";
import { SIGNATURE_PROVIDER_TOKEN } from "../contracts/signature.tokens";
import { ApplySignatureEventService } from "./apply-signature-event.service";

/** Asks the provider what a webhook should have told, and applies it the same way. */
@Injectable()
export class ReconcileEnvelopeService {
  private readonly logger = new Logger(ReconcileEnvelopeService.name);

  constructor(
    @Inject(SIGNATURE_PROVIDER_TOKEN)
    private readonly signatureProvider: ISignatureProvider,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly applier: ApplySignatureEventService,
  ) {}

  async execute(envelopeId: string): Promise<void> {
    // Outside of the transaction: no row stays locked during the call.
    const event = await this.signatureProvider.findDocumentState(envelopeId);

    if (!event) {
      // A wrong account or environment also answers "not found". That must
      // never be enough to cancel contracts.
      this.logger.warn(
        `Envelope ${envelopeId} was not found at the provider; nothing changed.`,
      );
      return;
    }

    await this.dataSource.transaction((manager) =>
      this.applier.execute(manager, { ...event, envelopeId }),
    );
  }
}
