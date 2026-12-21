import { HttpStatus } from "@nestjs/common";

export const eventsErrors = {
  notFound: {
    code: "EVENTS_NOT_FOUND",
    status: HttpStatus.NOT_FOUND,
    message: "Evento não encontrado.",
  },
  assignmentNotFound: {
    code: "EVENT_ASSIGNMENT_NOT_FOUND",
    status: HttpStatus.NOT_FOUND,
    message: "Alocação do evento não encontrada.",
  },
  employeeNotFound: {
    code: "EVENT_EMPLOYEE_NOT_FOUND",
    status: HttpStatus.NOT_FOUND,
    message: "Funcionário não encontrado para alocação.",
  },
  employeeInactive: {
    code: "EVENT_EMPLOYEE_INACTIVE",
    status: HttpStatus.BAD_REQUEST,
    message: "O funcionário selecionado está inativo.",
  },
  employeeRequired: {
    code: "EVENT_EMPLOYEE_REQUIRED",
    status: HttpStatus.BAD_REQUEST,
    message: "O funcionário é obrigatório para salvar a alocação.",
  },
  employeePaymentRequired: {
    code: "EVENT_EMPLOYEE_PAYMENT_REQUIRED",
    status: HttpStatus.BAD_REQUEST,
    message: "O pagamento do funcionário é obrigatório para salvar a alocação.",
  },
  overtimeInvalidInterval: {
    code: "EVENT_OVERTIME_INVALID_INTERVAL",
    status: HttpStatus.BAD_REQUEST,
    message:
      "As horas extras devem ser informadas em intervalos de 30 minutos.",
  },
  noUpdateData: {
    code: "EVENT_NO_UPDATE_DATA",
    status: HttpStatus.BAD_REQUEST,
    message: "Nenhum dado foi fornecido para atualização do evento.",
  },
  employeeGenderMismatch: {
    code: "EVENT_EMPLOYEE_GENDER_MISMATCH",
    status: HttpStatus.BAD_REQUEST,
    message:
      "O sexo do funcionário selecionado não é compatível com o tipo de serviço desta alocação.",
  },
  employeeAlreadyAssignedOnDay: {
    code: "EVENT_EMPLOYEE_ALREADY_ASSIGNED_ON_DAY",
    status: HttpStatus.CONFLICT,
    message:
      "Este funcionário já está escalado em outra alocação no mesmo dia do evento.",
  },
  forbiddenEventAccess: {
    code: "EVENT_FORBIDDEN_ACCESS",
    status: HttpStatus.FORBIDDEN,
    message: "Você não tem permissão para acessar este evento.",
  },
  rosterEntryNotFound: {
    code: "EVENT_ROSTER_ENTRY_NOT_FOUND",
    status: HttpStatus.NOT_FOUND,
    message: "Colaborador não encontrado na escala do evento.",
  },
  rosterItemNotFound: {
    code: "EVENT_ROSTER_ITEM_NOT_FOUND",
    status: HttpStatus.NOT_FOUND,
    message: "Cargo não encontrado neste evento.",
  },
  rosterItemNotStaffed: {
    code: "EVENT_ROSTER_ITEM_NOT_STAFFED",
    status: HttpStatus.BAD_REQUEST,
    message: "Este item do evento não recebe colaboradores.",
  },
  rosterLocked: {
    code: "EVENT_ROSTER_LOCKED",
    status: HttpStatus.BAD_REQUEST,
    message:
      "A escala não pode ser alterada em eventos concluídos ou cancelados.",
  },
  rosterShareCanceled: {
    code: "EVENT_ROSTER_SHARE_CANCELED",
    status: HttpStatus.BAD_REQUEST,
    message: "Eventos cancelados não enviam a lista de pré-evento.",
  },
  rosterShareEmpty: {
    code: "EVENT_ROSTER_SHARE_EMPTY",
    status: HttpStatus.BAD_REQUEST,
    message: "Aponte ao menos um colaborador antes de enviar a lista.",
  },
  rosterShareNoRecipients: {
    code: "EVENT_ROSTER_SHARE_NO_RECIPIENTS",
    status: HttpStatus.BAD_REQUEST,
    message:
      "Nenhum destinatário com e-mail: cadastre o e-mail dos colaboradores ou informe outros endereços.",
  },
  rosterShareSendFailed: {
    code: "EVENT_ROSTER_SHARE_SEND_FAILED",
    status: HttpStatus.BAD_GATEWAY,
    message: "Não foi possível enviar a lista por e-mail. Tente novamente.",
  },
  rosterEmployeeAlreadyOnDay: {
    code: "EVENT_ROSTER_EMPLOYEE_ALREADY_ON_DAY",
    status: HttpStatus.CONFLICT,
    message:
      "Este colaborador já está na escala deste dia do evento, em um dos cargos.",
  },
  rosterItemOtherDay: {
    code: "EVENT_ROSTER_ITEM_OTHER_DAY",
    status: HttpStatus.BAD_REQUEST,
    message: "Escolha um cargo do mesmo dia do evento.",
  },
  assignmentLocked: {
    code: "EVENT_ASSIGNMENT_LOCKED",
    status: HttpStatus.BAD_REQUEST,
    message: "As alocações não podem ser alteradas em eventos cancelados.",
  },
} as const;
