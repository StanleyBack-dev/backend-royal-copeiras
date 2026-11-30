import { Inject, Injectable, Logger } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource } from "typeorm";
import type { ISignatureProvider } from "../contracts/signature-provider.contract";
import { SIGNATURE_PROVIDER_TOKEN } from "../contracts/signature.tokens";
import { SignatureEntity } from "../entities/signature.entity";
import { SignatureRequestEntity } from "../entities/signature-request.entity";
import { SignatureStatus } from "../enums/signature-status.enum";

@Injectable()
export class CancelSignatureRequestService {
  private readonly logger = new Logger(CancelSignatureRequestService.name);

  constructor(
    @Inject(SIGNATURE_PROVIDER_TOKEN)
    private readonly signatureProvider: ISignatureProvider,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async execute(requestId: string): Promise<void> {
    const requests = this.dataSource.getRepository(SignatureRequestEntity);
    const active = await requests.findOne({
      where: { envelopeId: requestId, isActive: true },
    });

    // Closed first: the provider announces the cancellation by webhook, which
    // must not be taken for a cancellation of the contract itself.
    if (active) {
      await requests.update(active.idSignatureRequests, { isActive: false });
    }

    try {
      await this.signatureProvider.cancelRequest(requestId);
    } catch (error) {
      await this.reopen(active);
      throw error;
    }

    // Who already signed keeps the record of it.
    await this.dataSource
      .getRepository(SignatureEntity)
      .update(
        { envelopeId: requestId, status: SignatureStatus.PENDING },
        { status: SignatureStatus.CANCELLED },
      );
  }

  private async reopen(request: SignatureRequestEntity | null): Promise<void> {
    if (!request) {
      return;
    }

    try {
      await this.dataSource
        .getRepository(SignatureRequestEntity)
        .update(request.idSignatureRequests, { isActive: true });
    } catch (error) {
      // Another request may have been opened for the contract meanwhile.
      this.logger.warn(
        `Could not reopen signature request ${request.idSignatureRequests}: ${(error as Error).message}`,
      );
    }
  }
}
