import { Inject, Injectable } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource } from "typeorm";
import type { ISignatureProvider } from "../contracts/signature-provider.contract";
import { SIGNATURE_PROVIDER_TOKEN } from "../contracts/signature.tokens";
import { SignatureEntity } from "../entities/signature.entity";
import { SignatureRequestEntity } from "../entities/signature-request.entity";
import { SignatureStatus } from "../enums/signature-status.enum";

@Injectable()
export class CancelSignatureRequestService {
  constructor(
    @Inject(SIGNATURE_PROVIDER_TOKEN)
    private readonly signatureProvider: ISignatureProvider,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async execute(requestId: string): Promise<void> {
    await this.signatureProvider.cancelRequest(requestId);

    await this.dataSource.transaction(async (manager) => {
      // Who already signed keeps the record of it.
      await manager.update(
        SignatureEntity,
        { envelopeId: requestId, status: SignatureStatus.PENDING },
        { status: SignatureStatus.CANCELLED },
      );
      await manager.update(
        SignatureRequestEntity,
        { envelopeId: requestId, isActive: true },
        { isActive: false },
      );
    });
  }
}
