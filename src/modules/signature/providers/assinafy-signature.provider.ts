import { Injectable, Logger } from "@nestjs/common";
import { AppException } from "../../../common/exceptions/app-exception";
import { APP_ERRORS } from "../../../common/exceptions/app-errors.catalog";
import type {
  ISignatureProvider,
  ProviderAssignment,
  ProviderDocument,
  SignatureStatusResult,
} from "../contracts/signature-provider.contract";
import { SignatureSignerInputDto } from "../dtos/signature-signer-input.dto";
import { SignatureStatus } from "../enums/signature-status.enum";
import { SignatureWebhookEvent } from "../interfaces/signature-webhook.interface";
import { parseSignatureWebhook } from "../utils/parse-signature-webhook.util";
import { mapAssinafyStatus } from "../utils/map-assinafy-status.util";
import { AssinafyHttpClient, getAssinafyFailure } from "./assinafy-http.client";

interface AssinafyAssignment {
  id?: string;
  signing_urls?: Array<{ signer_id?: string; url?: string | null }>;
  signers?: Array<{
    id?: string;
    full_name?: string | null;
    email?: string | null;
  }>;
}

interface AssinafyDocument {
  id?: string;
  status?: string;
  assignment?: AssinafyAssignment | null;
  updated_at?: string;
}

interface AssinafySigner {
  id?: string;
  email?: string | null;
}

const MAX_ASSIGNMENT_ATTEMPTS = 6;
const OPEN_STATUSES = [SignatureStatus.PENDING, SignatureStatus.SIGNED];

@Injectable()
export class AssinafySignatureProvider implements ISignatureProvider {
  private readonly logger = new Logger(AssinafySignatureProvider.name);

  constructor(private readonly http: AssinafyHttpClient) {}

  async ensureSigners(signers: SignatureSignerInputDto[]): Promise<string[]> {
    this.http.ensureConfigured();

    // One at a time: two signers may share an e-mail, which the provider only
    // lets exist once.
    const ids: string[] = [];
    for (const signer of signers) {
      ids.push(await this.ensureSigner(signer));
    }
    return ids;
  }

  async uploadDocument(name: string, base64Content: string): Promise<string> {
    this.http.ensureConfigured();

    const formData = new FormData();
    formData.append(
      "file",
      new Blob([Buffer.from(base64Content, "base64")], {
        type: "application/pdf",
      }),
      name,
    );
    const document = await this.http.request<AssinafyDocument>(
      `/accounts/${this.http.accountId}/documents`,
      { method: "POST", body: formData },
    );

    return this.requireId(document, "upload");
  }

  async findOpenDocument(documentId: string): Promise<ProviderDocument | null> {
    const document = await this.findDocument(documentId);

    if (
      !document?.id ||
      !OPEN_STATUSES.includes(mapAssinafyStatus(document.status))
    ) {
      return null;
    }

    return {
      documentId: document.id,
      assignment: this.toAssignment(document.assignment),
    };
  }

  async createAssignment(
    documentId: string,
    signerIds: string[],
  ): Promise<ProviderAssignment> {
    this.http.ensureConfigured();

    for (let attempt = 1; ; attempt += 1) {
      try {
        const created = this.toAssignment(
          await this.http.request<AssinafyAssignment>(
            `/documents/${documentId}/assignments`,
            {
              method: "POST",
              body: JSON.stringify({ method: "virtual", signerIds }),
            },
          ),
        );
        if (created) {
          return created;
        }

        throw AppException.from(
          APP_ERRORS.signatures.providerRequestFailed,
          undefined,
        );
      } catch (error) {
        // The answer may have been lost after the assignment was created, and
        // repeating it answers 400. The document tells what really happened.
        const existing = this.toAssignment(
          (await this.findDocument(documentId))?.assignment,
        );
        if (existing) {
          this.logger.warn(`Assignment ja existente em ${documentId}`);
          return existing;
        }

        const isProcessing = getAssinafyFailure(error)
          ?.responseBody?.toLowerCase()
          .includes("metadata_processing");
        if (!isProcessing || attempt >= MAX_ASSIGNMENT_ATTEMPTS) {
          throw error;
        }

        await this.wait(1200 * attempt);
      }
    }
  }

  async getRequestStatus(requestId: string): Promise<SignatureStatusResult> {
    const document = await this.findDocument(requestId);

    if (!document?.id) {
      throw AppException.from(APP_ERRORS.signatures.requestNotFound, undefined);
    }

    const status = mapAssinafyStatus(document.status);

    return {
      requestId: document.id,
      status,
      providerRawStatus: document.status || "unknown",
      completedAt:
        status === SignatureStatus.SIGNED ? document.updated_at : undefined,
    };
  }

  async findDocumentState(
    documentId: string,
  ): Promise<SignatureWebhookEvent | null> {
    const document = await this.findDocument(documentId);

    return document?.id
      ? parseSignatureWebhook({ event: "reconciliation", object: document })
      : null;
  }

  async cancelRequest(requestId: string): Promise<void> {
    this.http.ensureConfigured();

    try {
      await this.http.request(`/documents/${requestId}`, { method: "DELETE" });
    } catch (error) {
      const status = getAssinafyFailure(error)?.status;
      if (status === 404) {
        return;
      }
      if (status === 400 || status === 409) {
        await this.assertNotSigned(requestId);
      }
      throw error;
    }
  }

  /** Other refusals are temporary: the file is still being processed. */
  private async assertNotSigned(documentId: string): Promise<void> {
    const document = await this.findDocument(documentId);
    if (mapAssinafyStatus(document?.status) === SignatureStatus.SIGNED) {
      throw AppException.from(APP_ERRORS.signatures.alreadySigned, undefined);
    }
  }

  private async findDocument(
    documentId: string,
  ): Promise<AssinafyDocument | null> {
    this.http.ensureConfigured();

    try {
      return await this.http.request<AssinafyDocument>(
        `/documents/${documentId}`,
        { method: "GET" },
      );
    } catch (error) {
      if (getAssinafyFailure(error)?.status === 404) {
        return null;
      }
      throw error;
    }
  }

  private async ensureSigner(input: SignatureSignerInputDto): Promise<string> {
    const existing = await this.findSignerIdByEmail(input.email);
    if (existing) {
      return existing;
    }

    try {
      const signer = await this.http.request<AssinafySigner>(
        `/accounts/${this.http.accountId}/signers`,
        {
          method: "POST",
          body: JSON.stringify({
            full_name: input.name,
            email: input.email,
            phone: input.phone,
          }),
        },
      );
      return this.requireId(signer, "signer");
    } catch (error) {
      // Another request may have created it, or the answer was lost.
      const created = await this.findSignerIdByEmail(input.email);
      if (created) {
        return created;
      }
      throw error;
    }
  }

  private async findSignerIdByEmail(email: string): Promise<string | null> {
    const normalizedEmail = email.trim().toLowerCase();
    const signers = await this.http.request<AssinafySigner[]>(
      `/accounts/${this.http.accountId}/signers?search=${encodeURIComponent(normalizedEmail)}&page=1&per-page=20`,
      { method: "GET" },
    );
    const match = (Array.isArray(signers) ? signers : []).find(
      (item) => (item.email || "").trim().toLowerCase() === normalizedEmail,
    );

    return match?.id || null;
  }

  private toAssignment(
    assignment?: AssinafyAssignment | null,
  ): ProviderAssignment | undefined {
    if (!assignment?.id) {
      return undefined;
    }

    return {
      signers: (assignment.signers ?? []).flatMap((signer) =>
        signer.id
          ? [
              {
                id: signer.id,
                name: signer.full_name ?? undefined,
                email: signer.email ?? undefined,
              },
            ]
          : [],
      ),
      signingUrls: (assignment.signing_urls ?? []).map((item) => ({
        signerId: item.signer_id,
        url: item.url ?? undefined,
      })),
    };
  }

  private requireId(resource: { id?: string } | undefined, kind: string) {
    if (!resource?.id) {
      this.logger.error(`Resposta da Assinafy sem ID (${kind})`);
      throw AppException.from(
        APP_ERRORS.signatures.providerRequestFailed,
        undefined,
      );
    }

    return resource.id;
  }

  private async wait(ms: number): Promise<void> {
    await new Promise<void>((resolve) => {
      setTimeout(resolve, ms);
    });
  }
}
