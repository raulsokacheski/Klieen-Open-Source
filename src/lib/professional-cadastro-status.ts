import { isSecretariadoProfessionalType } from '@/lib/professional-type'

export type ProfessionalCadastroFieldCheck = {
  id: string
  ok: boolean
  okLabel: string
  failLabel: string
  /** Nome curto para listas compactas (ex.: "Bio", "Telefone"). */
  shortLabel: string
}

export type ProfessionalGestaoFieldCheck = {
  id: string
  ok: boolean
  shortLabel: string
}

export type ProfessionalSetupSummary = {
  cadastroDone: number
  cadastroTotal: number
  gestaoDone: number
  gestaoTotal: number
  pendingLabels: string[]
  allReady: boolean
}

export type ProfessionalCadastroStatusInput = {
  professional_type?: string | null
  profession?: string | null
  practice_areas?: string[]
  avatar_url?: string | null
  logo_url?: string | null
  public_description?: string | null
  phone?: string | null
  linked_user_email?: string | null
  pendingInvite?: { id: string; invited_email: string } | null
  agenda_location_ids?: string[]
}

/** Checks rápidos dos campos do formulário de cadastro / perfil. */
export function getProfessionalCadastroChecks(
  professional: ProfessionalCadastroStatusInput,
): ProfessionalCadastroFieldCheck[] {
  if (isSecretariadoProfessionalType(professional.professional_type)) {
    const unitsOk = (professional.agenda_location_ids?.length ?? 0) > 0
    const linked = Boolean(professional.linked_user_email?.trim())
    const invitePending = Boolean(professional.pendingInvite)

    return [
      {
        id: 'units',
        ok: unitsOk,
        okLabel: 'Unidades OK',
        failLabel: 'Unidades pendentes',
        shortLabel: 'Unidades',
      },
      {
        id: 'account',
        ok: linked,
        okLabel: 'Conta vinculada',
        failLabel: invitePending ? 'Convite pendente' : 'Conta pendente',
        shortLabel: invitePending ? 'Convite' : 'Conta',
      },
    ]
  }

  const hasSpecialty =
    Boolean(professional.profession?.trim()) ||
    (professional.practice_areas?.length ?? 0) > 0
  const hasAvatar = Boolean(professional.avatar_url?.trim())
  const hasBio = Boolean(professional.public_description?.trim())
  const hasLogo = Boolean(professional.logo_url?.trim())
  const hasPhone = Boolean(professional.phone?.trim())
  const linked = Boolean(professional.linked_user_email?.trim())
  const invitePending = Boolean(professional.pendingInvite)

  return [
    {
      id: 'specialty',
      ok: hasSpecialty,
      okLabel: 'Especialidade OK',
      failLabel: 'Especialidade pendente',
      shortLabel: 'Especialidade',
    },
    {
      id: 'avatar',
      ok: hasAvatar,
      okLabel: 'Foto OK',
      failLabel: 'Foto pendente',
      shortLabel: 'Foto',
    },
    {
      id: 'bio',
      ok: hasBio,
      okLabel: 'Bio OK',
      failLabel: 'Bio pendente',
      shortLabel: 'Bio',
    },
    {
      id: 'logo',
      ok: hasLogo,
      okLabel: 'Logo OK',
      failLabel: 'Logo pendente',
      shortLabel: 'Logo',
    },
    {
      id: 'phone',
      ok: hasPhone,
      okLabel: 'Telefone OK',
      failLabel: 'Telefone pendente',
      shortLabel: 'Telefone',
    },
    {
      id: 'account',
      ok: linked,
      okLabel: 'Conta vinculada',
      failLabel: invitePending ? 'Convite pendente' : 'Conta pendente',
      shortLabel: invitePending ? 'Convite' : 'Conta',
    },
  ]
}

export function getProfessionalGestaoChecks(
  scheduleOk: boolean,
  servicesOk: boolean,
  prontuarioOk: boolean,
): ProfessionalGestaoFieldCheck[] {
  return [
    { id: 'schedule', ok: scheduleOk, shortLabel: 'Horários' },
    { id: 'services', ok: servicesOk, shortLabel: 'Serviços' },
    { id: 'prontuario', ok: prontuarioOk, shortLabel: 'Prontuário' },
  ]
}

export function getProfessionalSetupSummary(
  professional: ProfessionalCadastroStatusInput,
  gestao: ProfessionalGestaoFieldCheck[],
): ProfessionalSetupSummary {
  const cadastro = getProfessionalCadastroChecks(professional)
  const cadastroDone = cadastro.filter((c) => c.ok).length
  const gestaoDone = gestao.filter((c) => c.ok).length
  const pendingLabels = [
    ...cadastro.filter((c) => !c.ok).map((c) => c.shortLabel),
    ...gestao.filter((c) => !c.ok).map((c) => c.shortLabel),
  ]

  return {
    cadastroDone,
    cadastroTotal: cadastro.length,
    gestaoDone,
    gestaoTotal: gestao.length,
    pendingLabels,
    allReady:
      cadastroDone === cadastro.length &&
      (gestao.length === 0 || gestaoDone === gestao.length),
  }
}
