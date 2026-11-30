import { Inject, Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { IsNull, Raw, Repository } from "typeorm";
import { AppException } from "../../../common/exceptions/app-exception";
import { APP_ERRORS } from "../../../common/exceptions/app-errors.catalog";
import { buildRequestFingerprint } from "../../idempotency/utils/build-request-fingerprint.util";
import {
  SIGNATURE_PROVIDER_NAME,
  SIGNER_TYPES,
} from "../constants/signature-request.constant";
import type {
  ISignatureProvider,
  ProviderAssignment,
} from "../contracts/signature-provider.contract";
import { SIGNATURE_PROVIDER_TOKEN } from "../contracts/signature.tokens";
import { CreateSignatureRequestInputDto } from "../dtos/create-signature-request-input.dto";
import { SignatureRequestResponseDto } from "../dtos/signature-request-response.dto";
import { SignatureEntity } from "../entities/signature.entity";
import { SignatureRequestStep } from "../enums/signature-request-step.enum";
import { SignatureStatus } from "../enums/signature-status.enum";
import { SignerType } from "../enums/signer-type.enum";
import { ClaimedSignatureRequest } from "../interfaces/signature-request.interface";
import { SignatureRequestStoreService } from "./signature-request-store.service";

const ENDED_STATUSES = [
  SignatureStatus.REJECTED,
  SignatureStatus.CANCELLED,
  SignatureStatus.EXPIRED,
];

@Injectable()
export class CreateSignatureRequestService {
  private readonly logger = new Logger(CreateSignatureRequestService.name);

  constructor(
    @Inject(SIGNATURE_PROVIDER_TOKEN)
    private readonly signatureProvider: ISignatureProvider,
    @InjectRepository(SignatureEntity)
    private readonly signaturesRepository: Repository<SignatureEntity>,
    private readonly store: SignatureRequestStoreService,
  ) {}

  /**
   * Safe to call again after any failure: each step done at the provider is
   * recorded, so a new attempt continues from there instead of repeating it.
   *
   * `contentHash` identifies what is being signed. The PDF itself cannot, since
   * it embeds its generation time.
   */
  async execute(
    input: CreateSignatureRequestInputDto,
    contentHash: string = buildRequestFingerprint(input),
  ): Promise<SignatureRequestResponseDto> {
    const idContracts = input.externalReference;

    if (!idContracts) {
      return this.sendUntracked(input);
    }

    // Envelopes sent before requests were tracked have no request row.
    const legacy = await this.signaturesRepository.find({
      where: {
        idContracts,
        status: SignatureStatus.PENDING,
        idSignatureRequests: IsNull(),
        envelopeId: Raw(
          (column) =>
            `NOT EXISTS (SELECT 1 FROM tb_signature_cancellations x WHERE x.envelope_id = ${column})`,
        ),
      },
      order: { signerIndex: "ASC" },
    });
    if (legacy.length > 0) {
      return this.reuse(legacy);
    }

    const request = await this.claim(idContracts, contentHash);

    try {
      return await this.resume(request, input, contentHash);
    } finally {
      await this.release(request);
    }
  }

  private async resume(
    request: ClaimedSignatureRequest,
    input: CreateSignatureRequestInputDto,
    contentHash: string,
  ): Promise<SignatureRequestResponseDto> {
    if (request.step === SignatureRequestStep.COMPLETED) {
      const signatures = await this.signaturesRepository.find({
        where: { idSignatureRequests: request.id },
        order: { signerIndex: "ASC" },
      });
      const ended = signatures.some((item) =>
        ENDED_STATUSES.includes(item.status),
      );
      if (signatures.length > 0 && !ended) {
        return this.reuse(signatures);
      }

      return this.startOver(request, input, contentHash);
    }

    if (request.contentHash !== contentHash) {
      // The contract changed since the unfinished attempt. Its document may
      // already be with the client, so it has to be gone before a new one goes.
      if (request.envelopeId) {
        await this.signatureProvider.cancelRequest(request.envelopeId);
      }

      return this.startOver(request, input, contentHash);
    }

    return this.send(request, input);
  }

  private async startOver(
    previous: ClaimedSignatureRequest,
    input: CreateSignatureRequestInputDto,
    contentHash: string,
  ): Promise<SignatureRequestResponseDto> {
    await this.store.close(previous);
    const request = await this.claim(previous.idContracts, contentHash);

    try {
      return await this.send(request, input);
    } finally {
      await this.release(request);
    }
  }

  private async send(
    claimed: ClaimedSignatureRequest,
    input: CreateSignatureRequestInputDto,
  ): Promise<SignatureRequestResponseDto> {
    let request = claimed;

    const signerIds =
      request.signerIds ??
      (await this.signatureProvider.ensureSigners(input.signers));
    if (!request.signerIds) {
      request = await this.store.saveSigners(request, signerIds);
    }

    const existing = request.envelopeId
      ? await this.signatureProvider.findOpenDocument(request.envelopeId)
      : null;
    let envelopeId = existing?.documentId;
    let assignment = existing?.assignment;

    if (!envelopeId) {
      envelopeId = await this.signatureProvider.uploadDocument(
        input.documentName,
        input.documentBase64,
      );
      request = await this.saveDocument(request, envelopeId);
    }

    if (assignment) {
      this.logger.warn(
        `Contract ${request.idContracts}: adopting the assignment a previous attempt created (envelopeId=${envelopeId}).`,
      );
    } else {
      // This is what e-mails the signers: make sure the request is still ours.
      await this.store.renew(request);
      assignment = await this.signatureProvider.createAssignment(
        envelopeId,
        signerIds,
      );
    }

    const signatures = this.buildSignatures(
      request.idContracts,
      envelopeId,
      input,
      signerIds,
      assignment,
    );
    await this.store.complete(request, signatures);

    return {
      requestId: envelopeId,
      status: SignatureStatus.PENDING,
      providerRawStatus: "pending_signature",
      signatureUrl: signatures[0]?.signatureUrl,
    };
  }

  /** A document that could not be recorded would never be found again. */
  private async saveDocument(
    request: ClaimedSignatureRequest,
    envelopeId: string,
  ): Promise<ClaimedSignatureRequest> {
    try {
      return await this.store.saveDocument(request, envelopeId);
    } catch (error) {
      await this.signatureProvider
        .cancelRequest(envelopeId)
        .catch(() =>
          this.logger.error(`Document ${envelopeId} was left unused`),
        );
      throw error;
    }
  }

  private buildSignatures(
    idContracts: string,
    envelopeId: string,
    input: CreateSignatureRequestInputDto,
    signerIds: string[],
    assignment: ProviderAssignment,
  ) {
    return input.signers.map((signer, index) => ({
      idContracts,
      envelopeId,
      provider: SIGNATURE_PROVIDER_NAME,
      status: SignatureStatus.PENDING,
      // Matched by id: the provider does not promise to list links in the
      // order the signers were sent.
      signatureUrl: assignment.signingUrls.find(
        (item) => item.signerId === signerIds[index],
      )?.url,
      signedByName: signer.name,
      signedByEmail: signer.email,
      signedByDocument: signer.identifier,
      providerSignerId: signerIds[index],
      signerIndex: index,
      signerType: SIGNER_TYPES[index] ?? SignerType.OTHER,
    }));
  }

  /** Without a contract there is nothing to resume from or to persist. */
  private async sendUntracked(
    input: CreateSignatureRequestInputDto,
  ): Promise<SignatureRequestResponseDto> {
    const signerIds = await this.signatureProvider.ensureSigners(input.signers);
    const requestId = await this.signatureProvider.uploadDocument(
      input.documentName,
      input.documentBase64,
    );
    const assignment = await this.signatureProvider.createAssignment(
      requestId,
      signerIds,
    );

    return {
      requestId,
      status: SignatureStatus.PENDING,
      providerRawStatus: "pending_signature",
      signatureUrl: assignment.signingUrls.find(
        (item) => item.signerId === signerIds[0],
      )?.url,
    };
  }

  private async claim(
    idContracts: string,
    contentHash: string,
  ): Promise<ClaimedSignatureRequest> {
    const request = await this.store.claim(idContracts, contentHash);

    if (!request) {
      throw AppException.from(
        APP_ERRORS.signatures.requestInProgress,
        undefined,
      );
    }

    return request;
  }

  /** The lease expires by itself, so failing to release never hides a result. */
  private async release(request: ClaimedSignatureRequest): Promise<void> {
    try {
      await this.store.release(request);
    } catch (error) {
      this.logger.error(
        `Could not release signature request ${request.id}`,
        (error as Error)?.stack,
      );
    }
  }

  private reuse(signatures: SignatureEntity[]): SignatureRequestResponseDto {
    const client =
      signatures.find((item) => item.signerType === SignerType.CLIENT) ??
      signatures[0];

    this.logger.warn(
      `Contract ${client.idContracts} already has an active envelope (envelopeId=${client.envelopeId}).`,
    );

    return {
      requestId: client.envelopeId,
      status: client.status,
      providerRawStatus: client.status,
      signatureUrl: client.signatureUrl,
    };
  }
}
