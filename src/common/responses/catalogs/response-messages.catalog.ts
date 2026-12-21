export const RESPONSE_MESSAGES = {
  auth: {
    logout: {
      code: "AUTH_LOGOUT_SUCCESS",
      message: "Logout realizado com sucesso.",
    },
    passwordChanged: {
      code: "AUTH_PASSWORD_CHANGED",
      message: "Senha alterada com sucesso.",
    },
    passwordRecoveryRequested: {
      code: "AUTH_PASSWORD_RECOVERY_REQUESTED",
      message:
        "Se o e-mail estiver cadastrado, voce recebera um codigo para recuperar a senha.",
    },
    passwordRecoveryCodeValidated: {
      code: "AUTH_PASSWORD_RECOVERY_CODE_VALIDATED",
      message: "Codigo validado com sucesso.",
    },
    passwordRecovered: {
      code: "AUTH_PASSWORD_RECOVERED",
      message: "Senha redefinida com sucesso.",
    },
  },
  users: {
    created: {
      code: "USER_CREATED",
      message: "Usuário criado com sucesso.",
    },
    updated: {
      code: "USER_UPDATED",
      message: "Usuário atualizado com sucesso.",
    },
    accessUpdated: {
      code: "USER_ACCESS_UPDATED",
      message: "Acesso do usuário atualizado com sucesso.",
    },
    unlocked: {
      code: "USER_UNLOCKED",
      message: "Usuário desbloqueado com sucesso.",
    },
    permissionsUpdated: {
      code: "USER_PAGE_PERMISSIONS_UPDATED",
      message: "Permissões de páginas do usuário atualizadas com sucesso.",
    },
    listed: {
      code: "USERS_LISTED",
      message: "Usuários carregados com sucesso.",
    },
  },
  customers: {
    created: {
      code: "CUSTOMER_CREATED",
      message: "Cliente criado com sucesso.",
    },
    updated: {
      code: "CUSTOMER_UPDATED",
      message: "Cliente atualizado com sucesso.",
    },
    listed: {
      code: "CUSTOMERS_LISTED",
      message: "Clientes carregados com sucesso.",
    },
  },
  leads: {
    created: {
      code: "LEAD_CREATED",
      message: "Lead criado com sucesso.",
    },
    updated: {
      code: "LEAD_UPDATED",
      message: "Lead atualizado com sucesso.",
    },
    listed: {
      code: "LEADS_LISTED",
      message: "Leads carregados com sucesso.",
    },
  },
  budgets: {
    created: {
      code: "BUDGET_CREATED",
      message: "Orçamento criado com sucesso.",
    },
    updated: {
      code: "BUDGET_UPDATED",
      message: "Orçamento atualizado com sucesso.",
    },
    listed: {
      code: "BUDGETS_LISTED",
      message: "Orçamentos carregados com sucesso.",
    },
    previewGenerated: {
      code: "BUDGET_PREVIEW_GENERATED",
      message: "Preview do orçamento gerado com sucesso.",
    },
    emailSent: {
      code: "BUDGET_EMAIL_SENT",
      message: "Orçamento enviado por e-mail com sucesso.",
    },
  },
  contracts: {
    created: {
      code: "CONTRACT_CREATED",
      message: "Contrato criado com sucesso.",
    },
    updated: {
      code: "CONTRACT_UPDATED",
      message: "Contrato atualizado com sucesso.",
    },
    listed: {
      code: "CONTRACTS_LISTED",
      message: "Contratos carregados com sucesso.",
    },
    previewGenerated: {
      code: "CONTRACT_PREVIEW_GENERATED",
      message: "Preview do contrato gerado com sucesso.",
    },
    emailSent: {
      code: "CONTRACT_EMAIL_SENT",
      message: "Contrato enviado por e-mail com sucesso.",
    },
    signatureRequested: {
      code: "CONTRACT_SIGNATURE_REQUESTED",
      message: "Contrato enviado para assinatura com sucesso.",
    },
    closedWithoutSignature: {
      code: "CONTRACT_CLOSED_WITHOUT_SIGNATURE",
      message: "Contrato encerrado sem assinatura com sucesso.",
    },
    signatureConfirmed: {
      code: "CONTRACT_SIGNATURE_CONFIRMED",
      message: "Assinatura do contrato confirmada com sucesso.",
    },
  },
  signatures: {
    listed: {
      code: "SIGNATURES_LISTED",
      message: "Assinaturas carregadas com sucesso.",
    },
    requestCreated: {
      code: "SIGNATURE_REQUEST_CREATED",
      message: "Solicitacao de assinatura criada com sucesso.",
    },
    statusFetched: {
      code: "SIGNATURE_STATUS_FETCHED",
      message: "Status da assinatura carregado com sucesso.",
    },
    cancelled: {
      code: "SIGNATURE_CANCELLED",
      message: "Solicitacao de assinatura cancelada com sucesso.",
    },
    cancellationScheduled: {
      code: "SIGNATURE_CANCELLATION_SCHEDULED",
      message:
        "Cancelamento registrado. O provedor nao respondeu e vamos repetir automaticamente.",
    },
  },
  employees: {
    created: {
      code: "EMPLOYEE_CREATED",
      message: "Funcionário criado com sucesso.",
    },
    updated: {
      code: "EMPLOYEE_UPDATED",
      message: "Funcionário atualizado com sucesso.",
    },
    listed: {
      code: "EMPLOYEES_LISTED",
      message: "Funcionários carregados com sucesso.",
    },
  },
  positions: {
    created: {
      code: "POSITION_CREATED",
      message: "Cargo criado com sucesso.",
    },
    updated: {
      code: "POSITION_UPDATED",
      message: "Cargo atualizado com sucesso.",
    },
    listed: {
      code: "POSITIONS_LISTED",
      message: "Cargos carregados com sucesso.",
    },
  },
  supplies: {
    created: {
      code: "SUPPLY_CREATED",
      message: "Material criado com sucesso.",
    },
    updated: {
      code: "SUPPLY_UPDATED",
      message: "Material atualizado com sucesso.",
    },
    listed: {
      code: "SUPPLIES_LISTED",
      message: "Materiais carregados com sucesso.",
    },
  },
  events: {
    listed: {
      code: "EVENTS_LISTED",
      message: "Eventos carregados com sucesso.",
    },
    updated: {
      code: "EVENT_UPDATED",
      message: "Evento atualizado com sucesso.",
    },
    assignmentUpdated: {
      code: "EVENT_ASSIGNMENT_UPDATED",
      message: "Alocação do evento atualizada com sucesso.",
    },
    rosterLoaded: {
      code: "EVENT_ROSTER_LOADED",
      message: "Escala do evento carregada com sucesso.",
    },
    rosterEntryAdded: {
      code: "EVENT_ROSTER_ENTRY_ADDED",
      message: "Colaborador adicionado à escala.",
    },
    rosterEntryUpdated: {
      code: "EVENT_ROSTER_ENTRY_UPDATED",
      message: "Escala atualizada com sucesso.",
    },
    rosterEmailSent: {
      code: "EVENT_ROSTER_EMAIL_SENT",
      message: "Lista de pré-evento enviada por e-mail.",
    },
    rosterApplied: {
      code: "EVENT_ROSTER_APPLIED",
      message: "Lista de pré-evento aplicada à equipe.",
    },
    rosterEntryRemoved: {
      code: "EVENT_ROSTER_ENTRY_REMOVED",
      message: "Colaborador removido da escala.",
    },
  },
  profiles: {
    updated: {
      code: "PROFILE_UPDATED",
      message: "Perfil atualizado com sucesso.",
    },
  },
  companyProfile: {
    fetched: {
      code: "COMPANY_PROFILE_FETCHED",
      message: "Perfil da empresa carregado com sucesso.",
    },
    updated: {
      code: "COMPANY_PROFILE_UPDATED",
      message: "Perfil da empresa atualizado com sucesso.",
    },
  },
  publicIntake: {
    listed: {
      code: "PUBLIC_INTAKE_CODES_LISTED",
      message: "Códigos carregados com sucesso.",
    },
    codeGenerated: {
      code: "PUBLIC_INTAKE_CODE_GENERATED",
      message: "Código gerado com sucesso.",
    },
    codeVerified: {
      code: "PUBLIC_INTAKE_CODE_VERIFIED",
      message: "Código verificado com sucesso.",
    },
    submitted: {
      code: "PUBLIC_INTAKE_SUBMITTED",
      message: "Informações recebidas com sucesso.",
    },
  },
  payments: {
    created: {
      code: "PAYMENT_CREATED",
      message: "Pagamento criado com sucesso.",
    },
    updated: {
      code: "PAYMENT_UPDATED",
      message: "Pagamento atualizado com sucesso.",
    },
    listed: {
      code: "PAYMENTS_LISTED",
      message: "Pagamentos carregados com sucesso.",
    },
  },
} as const;
