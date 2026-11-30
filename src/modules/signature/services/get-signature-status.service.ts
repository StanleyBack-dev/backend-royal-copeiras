import { Inject, Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import type { ISignatureProvider } from "../contracts/signature-provider.contract";
import { SIGNATURE_PROVIDER_TOKEN } from "../contracts/signature.tokens";
import { SignatureRequestResponseDto } from "../dtos/signature-request-response.dto";
import { SignatureEntity } from "../entities/signature.entity";
import { SignatureStatus } from "../enums/signature-status.enum";

const FINAL_STATUSES = [
  SignatureStatus.SIGNED,
  SignatureStatus.REJECTED,
  SignatureStatus.CANCELLED,
  SignatureStatus.EXPIRED,
];

@Injectable()
export class GetSignatureStatusService {
  constructor(
    @Inject(SIGNATURE_PROVIDER_TOKEN)
    private readonly signatureProvider: ISignatureProvider,
    @InjectRepository(SignatureEntity)
    private readonly signaturesRepository: Repository<SignatureEntity>,
  ) {}

  async execute(requestId: string): Promise<SignatureRequestResponseDto> {
    const response = await this.signatureProvider.getRequestStatus(requestId);

    // The status is of the whole document. While it is open, each signer's own
    // progress must not be overwritten by it.
    if (FINAL_STATUSES.includes(response.status)) {
      await this.signaturesRepository.update(
        { envelopeId: requestId, status: SignatureStatus.PENDING },
        {
          status: response.status,
          ...(response.completedAt
            ? { signedAt: new Date(response.completedAt) }
            : {}),
        },
      );
    }

    return { ...response };
  }
}
