import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AppException } from "../../../common/exceptions/app-exception";
import { APP_ERRORS } from "../../../common/exceptions/app-errors.catalog";

const MAX_ATTEMPTS = 3;
const BASE_DELAY_MS = 300;
const MAX_RETRY_AFTER_MS = 5000;
const TOO_MANY_REQUESTS = 429;

/** What went wrong at the provider; no status means the outcome is unknown. */
export interface AssinafyFailure {
  status?: number;
  path: string;
  responseBody?: string;
  retryAfterMs?: number;
}

export function getAssinafyFailure(
  error: unknown,
): AssinafyFailure | undefined {
  if (!(error instanceof AppException)) {
    return undefined;
  }

  return (error.getResponse() as { details?: AssinafyFailure }).details;
}

@Injectable()
export class AssinafyHttpClient {
  private readonly logger = new Logger(AssinafyHttpClient.name);
  private readonly baseUrl: string;
  private readonly apiKey?: string;
  private readonly apiToken?: string;
  private readonly timeoutMs: number;
  readonly accountId?: string;

  constructor(configService: ConfigService) {
    this.baseUrl = (
      configService.get<string>("ASSINAFY_BASE_URL") || ""
    ).replace(/\/+$/, "");
    this.accountId = configService.get<string>("ASSINAFY_ACCOUNT_ID");
    this.apiKey = configService.get<string>("ASSINAFY_API_KEY");
    this.apiToken = configService.get<string>("ASSINAFY_API_TOKEN");
    this.timeoutMs = configService.get<number>("ASSINAFY_TIMEOUT_MS") ?? 15000;
  }

  ensureConfigured(): void {
    if (!this.baseUrl || (!this.apiKey && !this.apiToken) || !this.accountId) {
      throw AppException.from(
        APP_ERRORS.signatures.integrationNotConfigured,
        undefined,
      );
    }
  }

  /**
   * Reads and deletes are repeated on transient failures. A POST is only
   * repeated when the provider refused it before doing anything (429): after a
   * timeout or a 5xx it may have taken effect.
   */
  async request<T>(path: string, init: RequestInit): Promise<T> {
    const isRepeatable = (init.method ?? "GET") !== "POST";

    for (let attempt = 1; ; attempt += 1) {
      try {
        return await this.send<T>(path, init);
      } catch (error) {
        const failure = getAssinafyFailure(error);
        const status = failure?.status;
        const isTransient =
          status === TOO_MANY_REQUESTS ||
          (isRepeatable && (status === undefined || status >= 500));

        if (!isTransient || attempt >= MAX_ATTEMPTS) {
          throw error;
        }

        const jitter = Math.random() * BASE_DELAY_MS;
        const backoff = BASE_DELAY_MS * 2 ** (attempt - 1) + jitter;
        await new Promise((resolve) =>
          setTimeout(resolve, Math.max(backoff, failure?.retryAfterMs ?? 0)),
        );
      }
    }
  }

  private async send<T>(path: string, init: RequestInit): Promise<T> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(`${this.baseUrl}${path}`, {
        ...init,
        signal: controller.signal,
        headers: {
          ...(this.apiToken
            ? { Authorization: `Bearer ${this.apiToken}` }
            : {}),
          ...(this.apiKey ? { "X-Api-Key": this.apiKey } : {}),
          ...(init.body instanceof FormData
            ? {}
            : { "Content-Type": "application/json" }),
        },
      });

      if (!response.ok) {
        throw await this.toFailure(path, response);
      }

      if (response.status === 204) {
        return undefined as T;
      }

      return this.unwrap<T>(await response.json());
    } catch (error) {
      if (error instanceof AppException) {
        throw error;
      }

      this.logger.error("Falha de comunicacao com Assinafy", error as Error);
      throw AppException.from(
        APP_ERRORS.signatures.providerRequestFailed,
        undefined,
        { path },
      );
    } finally {
      clearTimeout(timeout);
    }
  }

  /** Responses come as `{ status, message, data }`. */
  private unwrap<T>(payload: unknown): T {
    const isEnvelope =
      typeof payload === "object" && payload !== null && "data" in payload;

    return (isEnvelope ? payload.data : payload) as T;
  }

  private async toFailure(
    path: string,
    response: Response,
  ): Promise<AppException> {
    const responseBody = await response.text();
    const retryAfterSeconds = Number(response.headers.get("retry-after"));
    this.logger.error(
      `Erro Assinafy [${response.status}] ${responseBody || "<sem body>"}`,
    );

    return AppException.from(
      response.status === 404
        ? APP_ERRORS.signatures.requestNotFound
        : APP_ERRORS.signatures.providerRequestFailed,
      undefined,
      {
        status: response.status,
        path,
        responseBody,
        ...(retryAfterSeconds > 0
          ? {
              retryAfterMs: Math.min(
                retryAfterSeconds * 1000,
                MAX_RETRY_AFTER_MS,
              ),
            }
          : {}),
      },
    );
  }
}
