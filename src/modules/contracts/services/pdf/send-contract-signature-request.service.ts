import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { AppException } from "../../../../common/exceptions/app-exception";
import { APP_ERRORS } from "../../../../common/exceptions/app-errors.catalog";
import { AuthPermission } from "../../../auth/enums/auth-permission.enum";
import { AuthorizationService } from "../../../auth/services/authorization.service";
import { LeadsEntity } from "../../../leads/entities/leads.entity";
import { buildRequestFingerprint } from "../../../idempotency/utils/build-request-fingerprint.util";
import { CancelEnvelopesService } from "../../../signature/services/cancel-envelopes.service";
import { CreateSignatureRequestService } from "../../../signature/services/create-signature-request.service";
import { SignatureRequestResponseDto } from "../../../signature/dtos/signature-request-response.dto";
import { ContractsEntity } from "../../entities/contracts.entity";
import { ContractStatus } from "../../enums/contract-status.enum";
import { buildContractPdfFileName } from "../../utils/build-contract-pdf-file-name.util";
import type { ContractPdfSnapshot } from "../../interfaces/contract-pdf-snapshot.interface";
import { GenerateContractProposalPdfDocumentService } from "./generate-contract-proposal-pdf-document.service";

export interface SendContractSignatureRequestInput {
  idContracts: string;
}

const SENDABLE_STATUSES = [
  ContractStatus.GENERATED,
  ContractStatus.PENDING_SIGNATURE,
];

@Injectable()
export class SendContractSignatureRequestService {
  constructor(
    @InjectRepository(ContractsEntity)
    private readonly contractsRepository: Repository<ContractsEntity>,
    @InjectRepository(LeadsEntity)
    private readonly leadsRepository: Repository<LeadsEntity>,
    private readonly authorizationService: AuthorizationService,
    private readonly configService: ConfigService,
    private readonly createSignatureRequestService: CreateSignatureRequestService,
    private readonly cancelEnvelopesService: CancelEnvelopesService,
    private readonly generateContractProposalPdfDocumentService: GenerateContractProposalPdfDocumentService,
  ) {}

  async execute(
    userId: string,
    input: SendContractSignatureRequestInput,
  ): Promise<void> {
    await this.authorizationService.assertPermissionForUserId(
      userId,
      AuthPermission.MANAGE_BUDGETS,
    );

    const contract = await this.contractsRepository.findOne({
      where: { idContracts: input.idContracts },
      relations: { lead: true },
    });

    if (!contract) {
      throw AppException.from(APP_ERRORS.contracts.notFound, undefined);
    }

    if (!contract.idLeads) {
      throw AppException.from(APP_ERRORS.budgets.leadRequired, undefined);
    }

    if (!SENDABLE_STATUSES.includes(contract.status)) {
      throw AppException.from(
        APP_ERRORS.contracts.invalidStatusTransition,
        undefined,
      );
    }

    const lead =
      contract.lead ||
      (await this.leadsRepository.findOne({
        where: { idLeads: contract.idLeads },
      }));

    if (!lead) {
      throw AppException.from(APP_ERRORS.leads.notFound, undefined);
    }

    if (!lead.email) {
      throw AppException.from(APP_ERRORS.contracts.leadHasNoEmail, undefined);
    }

    const document =
      await this.generateContractProposalPdfDocumentService.generateFromContract(
        contract,
      );
    const signers = [
      {
        name: lead.name,
        email: lead.email,
        phone: lead.phone,
        identifier: lead.document,
      },
      {
        name:
          this.configService.get<string>("CONTRACT_COMPANY_SIGNER_NAME") ||
          this.configService.get<string>("MAIL_FROM_NAME") ||
          "Royal Copeiras",
        email:
          this.configService.get<string>("CONTRACT_COMPANY_SIGNER_EMAIL") ||
          this.configService.get<string>("MAIL_FROM_EMAIL") ||
          "no-reply@royalcopeiras.com.br",
        phone: this.configService.get<string>("CONTRACT_COMPANY_SIGNER_PHONE"),
        identifier: this.configService.get<string>(
          "CONTRACT_COMPANY_SIGNER_IDENTIFIER",
        ),
      },
    ];
    const signatureRequest = await this.createSignatureRequestService.execute(
      {
        documentName: buildContractPdfFileName({
          contractNumber: contract.contractNumber,
          issueDate: contract.issueDate,
        }),
        documentBase64: document.pdfBuffer.toString("base64"),
        externalReference: contract.idContracts,
        signers,
      },
      this.buildContentHash(document.snapshot, signers),
    );

    await this.markAsSent(contract.idContracts, signatureRequest);
  }

  /**
   * The contract may have changed while the provider was being called: signed
   * already, or cancelled by someone else. Only a contract still waiting is
   * updated, and only the `signature` part of its snapshot.
   */
  private async markAsSent(
    idContracts: string,
    signatureRequest: SignatureRequestResponseDto,
  ): Promise<void> {
    const signature = JSON.stringify({
      signature: {
        requestId: signatureRequest.requestId,
        status: signatureRequest.providerRawStatus,
        signatureUrl: signatureRequest.signatureUrl,
      },
    });

    const { affected } = await this.contractsRepository
      .createQueryBuilder()
      .update(ContractsEntity)
      .set({
        status: ContractStatus.PENDING_SIGNATURE,
        sentVia: "signature_provider",
        sentAt: new Date(),
        contractSnapshot: () => "contract_snapshot || :signature::jsonb",
      })
      .where({ idContracts, status: In(SENDABLE_STATUSES) })
      .setParameter("signature", signature)
      .execute();

    if (affected) {
      return;
    }

    const current = await this.contractsRepository.findOne({
      where: { idContracts },
    });
    if (current?.status === ContractStatus.SIGNED) {
      return;
    }

    // The client must not be able to sign a contract that no longer stands.
    const unwanted = await this.contractsRepository.manager.transaction(
      (manager) =>
        this.cancelEnvelopesService.scheduleForContract(manager, idContracts),
    );
    await this.cancelEnvelopesService.attemptAll(unwanted);
    throw AppException.from(
      APP_ERRORS.contracts.invalidStatusTransition,
      undefined,
    );
  }

  /** The generation time and the status change without the content changing. */
  private buildContentHash(
    snapshot: ContractPdfSnapshot,
    signers: unknown,
  ): string {
    return buildRequestFingerprint({
      ...snapshot,
      generatedAt: undefined,
      contract: { ...snapshot.contract, status: undefined },
      signers,
    });
  }
}
