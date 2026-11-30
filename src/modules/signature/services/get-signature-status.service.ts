import { Inject, Injectable } from "@nestjs/common";
import type { ISignatureProvider } from "../contracts/signature-provider.contract";
import { SIGNATURE_PROVIDER_TOKEN } from "../contracts/signature.tokens";
import { SignatureRequestResponseDto } from "../dtos/signature-request-response.dto";
import { ReconcileEnvelopeService } from "./reconcile-envelope.service";

@Injectable()
export class GetSignatureStatusService {
  constructor(
    @Inject(SIGNATURE_PROVIDER_TOKEN)
    private readonly signatureProvider: ISignatureProvider,
    private readonly reconciler: ReconcileEnvelopeService,
  ) {}

  /** Asking for the status also records it, contract included. */
  async execute(requestId: string): Promise<SignatureRequestResponseDto> {
    const response = await this.signatureProvider.getRequestStatus(requestId);
    await this.reconciler.execute(requestId);

    return { ...response };
  }
}
