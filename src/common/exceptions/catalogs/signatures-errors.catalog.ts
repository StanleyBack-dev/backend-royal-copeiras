import { HttpStatus } from "@nestjs/common";

export const signaturesErrors = {
  integrationNotConfigured: {
    code: "SIGNATURES_INTEGRATION_NOT_CONFIGURED",
    status: HttpStatus.SERVICE_UNAVAILABLE,
    message:
      "Integracao de assinatura nao configurada. Verifique as variaveis da Assinafy.",
  },
  providerRequestFailed: {
    code: "SIGNATURES_PROVIDER_REQUEST_FAILED",
    status: HttpStatus.BAD_GATEWAY,
    message: "Falha ao comunicar com o provedor de assinatura.",
  },
  requestNotFound: {
    code: "SIGNATURES_REQUEST_NOT_FOUND",
    status: HttpStatus.NOT_FOUND,
    message: "Solicitacao de assinatura nao encontrada.",
  },
  requestInProgress: {
    code: "SIGNATURES_REQUEST_IN_PROGRESS",
    status: HttpStatus.CONFLICT,
    message:
      "Este contrato ja esta sendo enviado para assinatura. Aguarde alguns instantes e tente novamente.",
  },
  alreadySigned: {
    code: "SIGNATURES_ALREADY_SIGNED",
    status: HttpStatus.CONFLICT,
    message:
      "O documento ja foi assinado por todos e nao pode mais ser cancelado.",
  },
  noCompletedEnvelope: {
    code: "SIGNATURES_NO_COMPLETED_ENVELOPE",
    status: HttpStatus.CONFLICT,
    message:
      "Nenhum envio deste contrato foi assinado por todos. Use Encerrar sem assinatura.",
  },
  webhookNotReady: {
    code: "SIGNATURES_WEBHOOK_NOT_READY",
    status: HttpStatus.SERVICE_UNAVAILABLE,
    message: "Solicitacao de assinatura ainda em gravacao. Tente novamente.",
  },
  invalidPayload: {
    code: "SIGNATURES_INVALID_PAYLOAD",
    status: HttpStatus.BAD_REQUEST,
    message: "Payload de assinatura invalido.",
  },
};
