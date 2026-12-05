export const ACCOUNT_SUSPENSION_REASONS = [
  'titularity_not_confirmed',
  'invalid_documents',
  'terms_violation',
  'misuse_or_fraud',
  'duplicate_registration',
  'payment_or_plan',
  'legal_request',
  'other',
] as const

export type AccountSuspensionReason = (typeof ACCOUNT_SUSPENSION_REASONS)[number]

export type AccountSuspensionReasonDefinition = {
  adminLabel: string
  clientTitle: string
  clientSummary: string
  appealSteps: string[]
  /** Permite envio de novos documentos diretamente na tela de suspensão. */
  allowsDocumentResubmit: boolean
}

export const ACCOUNT_SUSPENSION_REASON_DEFINITIONS: Record<
  AccountSuspensionReason,
  AccountSuspensionReasonDefinition
> = {
  titularity_not_confirmed: {
    adminLabel: 'Titularidade não confirmada',
    clientTitle: 'Titularidade não confirmada',
    clientSummary:
      'Não conseguimos confirmar que você é titular ou representante autorizado do CPF/CNPJ cadastrado neste negócio.',
    allowsDocumentResubmit: false,
    appealSteps: [
      'Reúna documentos que comprovem vínculo (documento com foto, Cartão CNPJ ou procuração, conforme o caso).',
      'Entre em contato com o suporte informando o nome do negócio e o e-mail da conta.',
      'Aguarde a reanálise — responderemos pelo canal de suporte com orientações ou solicitação de novos documentos.',
    ],
  },
  invalid_documents: {
    adminLabel: 'Documentos inválidos ou insuficientes',
    clientTitle: 'Envie novos documentos',
    clientSummary:
      'Os arquivos anteriores não foram aceitos (ilegíveis, incompletos, vencidos ou sem vínculo com o cadastro). Envie novos comprovantes corrigidos para reanálise.',
    allowsDocumentResubmit: true,
    appealSteps: [
      'Confira o comparativo abaixo: o que aceitamos e o que costuma ser recusado.',
      'Envie um arquivo novo, legível e completo — não reutilize o mesmo documento rejeitado.',
      'Após o envio, sua conta volta para análise e nossa equipe revisa em até 2 dias úteis.',
    ],
  },
  terms_violation: {
    adminLabel: 'Violação dos termos de uso',
    clientTitle: 'Conta suspensa por violação dos termos',
    clientSummary:
      'Identificamos uso do KLIEEN em desacordo com os Termos de Uso ou políticas da plataforma.',
    allowsDocumentResubmit: false,
    appealSteps: [
      'Revise os Termos de Uso e identifique o que pode ter causado a suspensão.',
      'Se acredita que houve engano, contate o suporte explicando o contexto com o máximo de detalhe possível.',
      'A reativação depende de análise manual e confirmação de que o uso voltará a estar em conformidade.',
    ],
  },
  misuse_or_fraud: {
    adminLabel: 'Uso indevido ou suspeita de fraude',
    clientTitle: 'Conta suspensa por segurança',
    clientSummary:
      'Há indícios de uso indevido, tentativa de fraude ou cadastro com dados de terceiros. O acesso foi pausado para proteger titulares e pacientes.',
    allowsDocumentResubmit: false,
    appealSteps: [
      'Entre em contato pelo suporte usando o e-mail cadastrado na conta (não de terceiros).',
      'Esteja preparado para comprovar titularidade e legitimidade do negócio, se solicitado.',
      'Casos de fraude confirmada podem não ser reativados — a equipe informará a decisão por escrito no chamado.',
    ],
  },
  duplicate_registration: {
    adminLabel: 'Cadastro duplicado',
    clientTitle: 'CPF/CNPJ já vinculado a outra conta',
    clientSummary:
      'O documento fiscal informado já está associado a outro negócio ou usuário na plataforma. Mantemos um vínculo por titular/documento.',
    allowsDocumentResubmit: false,
    appealSteps: [
      'Acesse com a conta original, se você for o titular, ou peça transferência formal pelo suporte.',
      'Se o cadastro anterior não é seu, abra chamado informando o CPF/CNPJ e evidências de titularidade.',
      'Não crie um novo cadastro com o mesmo documento — isso mantém a suspensão automática.',
    ],
  },
  payment_or_plan: {
    adminLabel: 'Pendência de plano ou pagamento',
    clientTitle: 'Conta pausada por pendência comercial',
    clientSummary:
      'Há pendência relacionada ao plano, assinatura ou condições comerciais acordadas com o KLIEEN.',
    allowsDocumentResubmit: false,
    appealSteps: [
      'Verifique e-mails da conta sobre faturamento ou entre em contato com o suporte/comercial.',
      'Regularize a pendência indicada pela equipe ou esclareça divergências em um chamado.',
      'Após confirmação interna, a conta pode ser reativada manualmente.',
    ],
  },
  legal_request: {
    adminLabel: 'Determinação legal ou ordem de bloqueio',
    clientTitle: 'Acesso restrito por determinação legal',
    clientSummary:
      'O acesso foi restrito em cumprimento a obrigação legal, ordem de autoridade competente ou procedimento regulatório.',
    allowsDocumentResubmit: false,
    appealSteps: [
      'Consulte a notificação recebida por e-mail, se houver, para entender o escopo da restrição.',
      'Para dúvidas ou documentação complementar, utilize o suporte — informaremos o que pode ser divulgado.',
      'A reativação só ocorre quando a restrição legal deixar de vigorar ou for revista internamente.',
    ],
  },
  other: {
    adminLabel: 'Outro motivo (detalhar na mensagem)',
    clientTitle: 'Conta temporariamente indisponível',
    clientSummary:
      'O acesso a este negócio foi suspenso por decisão administrativa. Veja abaixo orientações adicionais, se houver.',
    allowsDocumentResubmit: false,
    appealSteps: [
      'Leia a mensagem da equipe KLIEEN, se exibida nesta tela.',
      'Abra um chamado no suporte explicando por que acredita que a suspensão deve ser revista.',
      'Aguarde retorno — reativações passam por análise manual.',
    ],
  },
}

const FALLBACK_REASON: AccountSuspensionReason = 'other'

export function parseAccountSuspensionReason(raw: unknown): AccountSuspensionReason {
  const value = String(raw ?? '').trim()
  if (ACCOUNT_SUSPENSION_REASONS.includes(value as AccountSuspensionReason)) {
    return value as AccountSuspensionReason
  }
  return FALLBACK_REASON
}

export function getAccountSuspensionReasonDefinition(
  reason: AccountSuspensionReason | null | undefined,
): AccountSuspensionReasonDefinition {
  const key = reason ? parseAccountSuspensionReason(reason) : FALLBACK_REASON
  return ACCOUNT_SUSPENSION_REASON_DEFINITIONS[key]
}

export function parseAccountSuspensionReasonFromForm(
  raw: FormDataEntryValue | null,
): AccountSuspensionReason | null {
  const value = String(raw ?? '').trim()
  if (!value) return null
  if (ACCOUNT_SUSPENSION_REASONS.includes(value as AccountSuspensionReason)) {
    return value as AccountSuspensionReason
  }
  return null
}

export function canResubmitVerificationWhileSuspended(
  reason: AccountSuspensionReason | null | undefined,
): boolean {
  if (!reason) return false
  return getAccountSuspensionReasonDefinition(reason).allowsDocumentResubmit
}
