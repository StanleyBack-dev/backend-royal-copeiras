import type {
  ISignatureProvider,
  ProviderAssignment,
  ProviderDocument,
} from "../contracts/signature-provider.contract";
import { SignatureStatus } from "../enums/signature-status.enum";

/**
 * In-memory provider for tests. A failure "before" means nothing happened at
 * the provider; "after" means it happened but the answer was lost.
 */
export class FakeSignatureProvider implements ISignatureProvider {
  readonly documents = new Map<string, ProviderDocument>();
  uploads = 0;
  emails = 0;
  reverseUrls = false;
  private failure?: string;

  failOnceAt(point: string): void {
    this.failure = point;
  }

  ensureSigners(signers: Array<{ email: string }>): Promise<string[]> {
    return this.step("signers", () =>
      signers.map((signer) => `id:${signer.email}`),
    );
  }

  uploadDocument(): Promise<string> {
    return this.step("upload", () => {
      this.uploads += 1;
      const documentId = `doc-${this.uploads}`;
      this.documents.set(documentId, { documentId });
      return documentId;
    });
  }

  findOpenDocument(documentId: string): Promise<ProviderDocument | null> {
    return Promise.resolve(this.documents.get(documentId) ?? null);
  }

  createAssignment(
    documentId: string,
    signerIds: string[],
  ): Promise<ProviderAssignment> {
    return this.step("assignment", () => {
      const document = this.documents.get(documentId);
      if (!document || document.assignment) {
        throw new Error("400");
      }
      this.emails += 1;
      const signingUrls = signerIds.map((signerId) => ({
        signerId,
        url: `http://sign/${signerId.slice(3)}`,
      }));
      document.assignment = {
        signingUrls: this.reverseUrls ? signingUrls.reverse() : signingUrls,
      };
      return document.assignment;
    });
  }

  getRequestStatus(requestId: string) {
    return Promise.resolve({
      requestId,
      status: SignatureStatus.PENDING,
      providerRawStatus: "pending_signature",
    });
  }

  cancelRequest(requestId: string): Promise<void> {
    return this.step("cancel", () => {
      this.documents.delete(requestId);
    });
  }

  private async step<T>(name: string, effect: () => T): Promise<T> {
    await new Promise((resolve) => setTimeout(resolve, 20));
    this.failAt(`${name}:before`);
    const result = effect();
    this.failAt(`${name}:after`);
    return result;
  }

  private failAt(point: string): void {
    if (this.failure === point) {
      this.failure = undefined;
      throw new Error(`failure at ${point}`);
    }
  }
}
