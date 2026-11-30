import { HttpStatus } from "@nestjs/common";

export const idempotencyErrors = {
  keyInvalid: {
    code: "IDEMPOTENCY_KEY_INVALID",
    status: HttpStatus.BAD_REQUEST,
    message: "Chave de idempotencia invalida.",
  },
  keyReused: {
    code: "IDEMPOTENCY_KEY_REUSED",
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    message:
      "Esta chave de idempotencia ja foi usada em uma solicitacao diferente.",
  },
  requestInProgress: {
    code: "IDEMPOTENCY_REQUEST_IN_PROGRESS",
    status: HttpStatus.CONFLICT,
    message:
      "Esta solicitacao ja esta em andamento. Aguarde alguns instantes e tente novamente.",
  },
};
