/**
 * Catálogo central de permissões do secretariado (painéis P e B).
 * Templates: recepcao | master | admin + overrides por módulo.
 */

import { GESTAO_HREF } from '@/lib/secretariado/gestao-routes'

export type SecretariadoTemplate = 'recepcao' | 'master' | 'admin'

export type SecretariadoModuleKey =
  | 'p_home'
  | 'p_agenda'
  | 'p_check_in'
  | 'p_requests'
  | 'p_consultas'
  | 'p_patients'
  | 'p_reports'
  | 'p_financeiro'
  | 'b_home'
  | 'b_reports'
  | 'b_financeiro'
  | 'b_setup_wizard'
  | 'b_services'
  | 'b_locations'
  | 'b_professionals'
  | 'b_gestao'
  | 'b_records'
  | 'b_integration_whatsapp'
  | 'b_integration_notifications'
  | 'b_integration_textos'
  | 'b_config'
  | 'b_profile'
  | 'b_danger_zone'
  | 'b_billing'
  | 'b_invite_secretary'

export type SecretariadoPermissions = Record<SecretariadoModuleKey, boolean>

export type SecretariadoModuleOverrides = Partial<Record<SecretariadoModuleKey, boolean>>

export const ALL_SECRETARIADO_MODULE_KEYS: SecretariadoModuleKey[] = [
  'p_home',
  'p_agenda',
  'p_check_in',
  'p_requests',
  'p_consultas',
  'p_patients',
  'p_reports',
  'p_financeiro',
  'b_home',
  'b_reports',
  'b_financeiro',
  'b_setup_wizard',
  'b_services',
  'b_locations',
  'b_professionals',
  'b_gestao',
  'b_records',
  'b_integration_whatsapp',
  'b_integration_notifications',
  'b_integration_textos',
  'b_config',
  'b_profile',
  'b_danger_zone',
  'b_billing',
  'b_invite_secretary',
]

/** Nunca configurável — servidor rejeita overrides true. */
export const HARD_DENY_MODULES: ReadonlySet<SecretariadoModuleKey> = new Set([
  'p_patients',
  'b_setup_wizard',
  'b_config',
  'b_danger_zone',
  'b_billing',
  'b_invite_secretary',
])

const P_MODULE_KEYS: SecretariadoModuleKey[] = [
  'p_home',
  'p_agenda',
  'p_check_in',
  'p_requests',
  'p_consultas',
  'p_patients',
  'p_reports',
  'p_financeiro',
]

const B_MODULE_KEYS: SecretariadoModuleKey[] = [
  'b_home',
  'b_reports',
  'b_financeiro',
  'b_setup_wizard',
  'b_services',
  'b_locations',
  'b_professionals',
  'b_gestao',
  'b_records',
  'b_integration_whatsapp',
  'b_integration_notifications',
  'b_integration_textos',
  'b_config',
  'b_profile',
  'b_danger_zone',
  'b_billing',
  'b_invite_secretary',
]

function allFalse(): SecretariadoPermissions {
  return Object.fromEntries(
    ALL_SECRETARIADO_MODULE_KEYS.map((k) => [k, false]),
  ) as SecretariadoPermissions
}

function preset(partial: SecretariadoModuleOverrides): SecretariadoPermissions {
  const base = allFalse()
  for (const [key, value] of Object.entries(partial)) {
    if (value === true) {
      base[key as SecretariadoModuleKey] = true
    }
  }
  return applyHardDeny(base)
}

/** Defaults por template (antes de overrides). */
export const TEMPLATE_PRESETS: Record<SecretariadoTemplate, SecretariadoPermissions> = {
  recepcao: preset({
    p_agenda: true,
    p_check_in: true,
    p_requests: true,
  }),
  master: preset({
    p_agenda: true,
    p_check_in: true,
    p_requests: true,
    p_consultas: true,
    b_home: true,
    b_gestao: true,
    b_professionals: true,
    b_locations: true,
    b_services: true,
  }),
  admin: preset({
    p_home: true,
    p_agenda: true,
    p_check_in: true,
    p_requests: true,
    p_consultas: true,
    p_reports: true,
    p_financeiro: true,
    b_home: true,
    b_reports: true,
    b_financeiro: true,
    b_services: true,
    b_locations: true,
    b_professionals: true,
    b_gestao: true,
    b_records: true,
    b_integration_whatsapp: true,
    b_integration_notifications: true,
    b_integration_textos: true,
    b_profile: true,
  }),
}

export function isSecretariadoTemplate(value: unknown): value is SecretariadoTemplate {
  return value === 'recepcao' || value === 'master' || value === 'admin'
}

export function applyHardDeny(permissions: SecretariadoPermissions): SecretariadoPermissions {
  const next = { ...permissions }
  for (const key of HARD_DENY_MODULES) {
    next[key] = false
  }
  return next
}

export function sanitizeSecretariadoOverrides(
  overrides: SecretariadoModuleOverrides,
): SecretariadoModuleOverrides {
  const migrated = migrateLegacyIntegrationOverrides(overrides)
  const clean: SecretariadoModuleOverrides = {}
  for (const [key, value] of Object.entries(migrated)) {
    if (key === 'b_integration') continue
    if (!ALL_SECRETARIADO_MODULE_KEYS.includes(key as SecretariadoModuleKey)) continue
    if (HARD_DENY_MODULES.has(key as SecretariadoModuleKey)) continue
    if (typeof value === 'boolean') {
      clean[key as SecretariadoModuleKey] = value
    }
  }
  return clean
}

/** Converte override legado `b_integration` nos três módulos atuais. */
export function migrateLegacyIntegrationOverrides(
  overrides: SecretariadoModuleOverrides,
): SecretariadoModuleOverrides {
  const next = { ...overrides }
  const legacy = (next as Record<string, boolean | undefined>).b_integration
  if (legacy === undefined) return next
  delete (next as Record<string, unknown>).b_integration
  for (const key of INTEGRATION_MODULE_KEYS) {
    if (next[key] === undefined) {
      next[key] = legacy
    }
  }
  return next
}

export const INTEGRATION_MODULE_KEYS = [
  'b_integration_whatsapp',
  'b_integration_notifications',
  'b_integration_textos',
] as const satisfies readonly SecretariadoModuleKey[]

export type SecretariadoIntegrationModuleKey = (typeof INTEGRATION_MODULE_KEYS)[number]

export function hasAnyIntegrationModule(permissions: SecretariadoPermissions): boolean {
  return INTEGRATION_MODULE_KEYS.some((key) => permissions[key])
}

export function requiredIntegrationModuleForPath(pathname: string): SecretariadoIntegrationModuleKey | null {
  if (pathname.startsWith('/b/dashboard/integration/whatsapp/textos')) {
    return 'b_integration_textos'
  }
  if (pathname.startsWith('/b/dashboard/integration/whatsapp/notificacoes')) {
    return 'b_integration_notifications'
  }
  if (pathname === '/b/dashboard/integration' || pathname.startsWith('/b/dashboard/integration/')) {
    return 'b_integration_whatsapp'
  }
  return null
}

export function resolveSecretariadoPermissions(
  template: SecretariadoTemplate,
  overrides: SecretariadoModuleOverrides = {},
): SecretariadoPermissions {
  const presetBase = TEMPLATE_PRESETS[template] ?? TEMPLATE_PRESETS.recepcao
  const merged = { ...presetBase }
  const clean = sanitizeSecretariadoOverrides(overrides)
  for (const key of ALL_SECRETARIADO_MODULE_KEYS) {
    if (key in clean) {
      merged[key] = clean[key]!
    }
  }
  return applyHardDeny(merged)
}

export function computeSecretariadoOverridesDiff(
  template: SecretariadoTemplate,
  effective: SecretariadoPermissions,
): SecretariadoModuleOverrides {
  const presetBase = TEMPLATE_PRESETS[template]
  const diff: SecretariadoModuleOverrides = {}
  for (const key of ALL_SECRETARIADO_MODULE_KEYS) {
    if (HARD_DENY_MODULES.has(key)) continue
    if (effective[key] !== presetBase[key]) {
      diff[key] = effective[key]
    }
  }
  return diff
}

export function hasSecretariadoModule(
  key: SecretariadoModuleKey,
  permissions: SecretariadoPermissions,
): boolean {
  return permissions[key] === true
}

export function hasAnyPModule(permissions: SecretariadoPermissions): boolean {
  return P_MODULE_KEYS.some((k) => permissions[k])
}

export function hasAnyBModule(permissions: SecretariadoPermissions): boolean {
  return B_MODULE_KEYS.some((k) => permissions[k])
}

const GESTAO_PATH_PATTERN = /\/b\/dashboard\/professionals\/[^/]+\/manage(?:\/|$)/

function isGestaoPath(pathname: string): boolean {
  if (pathname === GESTAO_HREF || pathname.startsWith(`${GESTAO_HREF}/`)) return true
  return GESTAO_PATH_PATTERN.test(pathname)
}

function isProfessionalsPath(pathname: string): boolean {
  if (!pathname.startsWith('/b/dashboard/professionals')) return false
  return !isGestaoPath(pathname)
}

function isRecordsPath(pathname: string): boolean {
  return pathname === '/b/dashboard/records' || pathname.startsWith('/b/dashboard/records/')
}

function isProfilePath(pathname: string): boolean {
  return pathname === '/b/dashboard/profile' || pathname.startsWith('/b/dashboard/profile/')
}

function isIntegrationPath(pathname: string): boolean {
  return pathname === '/b/dashboard/integration' || pathname.startsWith('/b/dashboard/integration/')
}

function isConfigPath(pathname: string): boolean {
  return pathname.startsWith('/b/dashboard/config')
}

function isDangerZonePath(pathname: string): boolean {
  return pathname.startsWith('/b/dashboard/config/zona-perigo')
}

function isBillingPath(pathname: string): boolean {
  return pathname === '/planos' || pathname.startsWith('/planos/')
}

/** Mapa pathname → módulo exigido (primeiro match wins). */
export function requiredModuleForPath(pathname: string): SecretariadoModuleKey | null {
  if (pathname.startsWith('/p/dashboard/config')) {
    return null
  }

  if (pathname === '/p/dashboard/home' || pathname.startsWith('/p/dashboard/home/')) {
    return 'p_home'
  }
  if (pathname === '/p/dashboard/agenda' || pathname.startsWith('/p/dashboard/agenda/')) {
    return 'p_agenda'
  }
  // Modo atendimento (caixa) — mesmo escopo operacional da agenda
  if (pathname === '/p/atendimento' || pathname.startsWith('/p/atendimento/')) {
    return 'p_agenda'
  }
  if (pathname === '/p/dashboard/check-in' || pathname.startsWith('/p/dashboard/check-in/')) {
    return 'p_check_in'
  }
  if (pathname === '/p/dashboard/requests' || pathname.startsWith('/p/dashboard/requests/')) {
    return 'p_requests'
  }
  if (pathname === '/p/dashboard/consultas' || pathname.startsWith('/p/dashboard/consultas/')) {
    return 'p_consultas'
  }
  if (pathname.startsWith('/p/dashboard/patients')) {
    return 'p_patients'
  }
  if (pathname.startsWith('/p/dashboard/reports')) {
    return 'p_reports'
  }
  if (pathname.startsWith('/p/dashboard/financeiro')) {
    return 'p_financeiro'
  }

  if (pathname.startsWith('/p/dashboard')) {
    return null
  }

  if (isBillingPath(pathname)) {
    return 'b_billing'
  }
  if (isDangerZonePath(pathname)) {
    return 'b_danger_zone'
  }
  if (isIntegrationPath(pathname)) {
    return requiredIntegrationModuleForPath(pathname)
  }
  if (isGestaoPath(pathname)) {
    return 'b_gestao'
  }
  if (isRecordsPath(pathname)) {
    return 'b_records'
  }
  if (isProfilePath(pathname)) {
    return 'b_profile'
  }
  if (isConfigPath(pathname)) {
    return 'b_config'
  }
  if (isProfessionalsPath(pathname)) {
    return 'b_professionals'
  }
  if (pathname === '/b/dashboard/locations' || pathname.startsWith('/b/dashboard/locations/')) {
    return 'b_locations'
  }
  if (pathname === '/b/dashboard/services' || pathname.startsWith('/b/dashboard/services/')) {
    return 'b_services'
  }
  if (pathname === '/b/dashboard/configuracao-inicial' || pathname.startsWith('/b/dashboard/configuracao-inicial/')) {
    return 'b_setup_wizard'
  }
  if (pathname === '/b/dashboard/home' || pathname.startsWith('/b/dashboard/home/')) {
    return 'b_home'
  }
  if (pathname === '/b/dashboard/reports' || pathname.startsWith('/b/dashboard/reports/')) {
    return 'b_reports'
  }
  if (pathname === '/b/dashboard/financeiro' || pathname.startsWith('/b/dashboard/financeiro/')) {
    return 'b_financeiro'
  }

  if (pathname.startsWith('/b/dashboard')) {
    return null
  }

  return null
}

export function isSecretariadoPathAllowed(
  pathname: string,
  permissions: SecretariadoPermissions,
): boolean {
  const required = requiredModuleForPath(pathname)
  if (required === null) {
    if (pathname.startsWith('/p/dashboard/help')) return true
    if (pathname.startsWith('/p/dashboard/novidades')) return true
    if (pathname.startsWith('/p/dashboard')) return false
    if (pathname.startsWith('/b/dashboard')) return false
    return true
  }
  return hasSecretariadoModule(required, permissions)
}

/** Ordem de preferência para landing do secretariado no painel B. */
const B_LANDING_MODULE_ORDER: Array<{ key: SecretariadoModuleKey; path: string }> = [
  { key: 'b_home', path: '/b/dashboard/home' },
  { key: 'b_gestao', path: GESTAO_HREF },
  { key: 'b_reports', path: '/b/dashboard/reports' },
  { key: 'b_financeiro', path: '/b/dashboard/financeiro' },
  { key: 'b_services', path: '/b/dashboard/services' },
  { key: 'b_locations', path: '/b/dashboard/locations' },
  { key: 'b_professionals', path: '/b/dashboard/professionals' },
  { key: 'b_records', path: '/b/dashboard/records' },
  { key: 'b_profile', path: '/b/dashboard/profile' },
  { key: 'b_integration_whatsapp', path: '/b/dashboard/integration' },
  { key: 'b_integration_notifications', path: '/b/dashboard/integration/whatsapp/notificacoes' },
  { key: 'b_integration_textos', path: '/b/dashboard/integration/whatsapp/textos' },
]

/** Ordem de preferência para landing do secretariado no painel P. */
const P_LANDING_MODULE_ORDER: SecretariadoModuleKey[] = [
  'p_home',
  'p_agenda',
  'p_check_in',
  'p_requests',
  'p_consultas',
  'p_reports',
  'p_financeiro',
]

const P_MODULE_LANDING_PATH: Partial<Record<SecretariadoModuleKey, string>> = {
  p_home: '/p/dashboard/home',
  p_agenda: '/p/dashboard/agenda',
  p_check_in: '/p/dashboard/check-in',
  p_requests: '/p/dashboard/requests',
  p_consultas: '/p/dashboard/consultas',
  p_reports: '/p/dashboard/reports',
  p_financeiro: '/p/dashboard/financeiro',
}

export function secretariadoLandingPathForModule(key: SecretariadoModuleKey): string | null {
  return P_MODULE_LANDING_PATH[key] ?? null
}

export const SECRETARIADO_HELP_FALLBACK = '/p/dashboard/help'

export function defaultSecretariadoLandingPath(
  permissions: SecretariadoPermissions,
  options?: { skipBPanel?: boolean },
): string {
  if (!options?.skipBPanel) {
    for (const { key, path } of B_LANDING_MODULE_ORDER) {
      if (hasSecretariadoModule(key, permissions)) return path
    }
  }

  for (const key of P_LANDING_MODULE_ORDER) {
    if (hasSecretariadoModule(key, permissions)) {
      const path = P_MODULE_LANDING_PATH[key]
      if (path) return path
    }
  }

  return SECRETARIADO_HELP_FALLBACK
}

export type SecretariadoModuleMeta = {
  key: SecretariadoModuleKey
  label: string
  description: string
  panel: 'p' | 'b'
  group: string
}

export const SECRETARIADO_MODULE_CATALOG: SecretariadoModuleMeta[] = [
  { key: 'p_home', label: 'Início', description: 'Visão geral do painel secretariado', panel: 'p', group: 'Painel Secretariado' },
  { key: 'p_agenda', label: 'Agenda', description: 'Calendário e agendamentos', panel: 'p', group: 'Painel Secretariado' },
  { key: 'p_check_in', label: 'Check-in', description: 'Recepção e fila de atendimento', panel: 'p', group: 'Painel Secretariado' },
  { key: 'p_requests', label: 'Solicitações', description: 'Pedidos de agendamento pendentes', panel: 'p', group: 'Painel Secretariado' },
  { key: 'p_consultas', label: 'Consultas', description: 'Histórico de consultas', panel: 'p', group: 'Painel Secretariado' },
  { key: 'p_reports', label: 'Meus Relatórios', description: 'Relatórios operacionais', panel: 'p', group: 'Painel Secretariado' },
  { key: 'p_financeiro', label: 'Financeiro', description: 'Lançamentos financeiros operacionais', panel: 'p', group: 'Painel Secretariado' },
  { key: 'b_home', label: 'Início', description: 'Visão geral do painel de configurações', panel: 'b', group: 'Painel de Configurações' },
  { key: 'b_reports', label: 'Relatórios', description: 'Relatórios do negócio', panel: 'b', group: 'Painel de Configurações' },
  { key: 'b_financeiro', label: 'Financeiro', description: 'Financeiro do negócio', panel: 'b', group: 'Painel de Configurações' },
  { key: 'b_services', label: 'Serviços', description: 'Catálogo de serviços do negócio', panel: 'b', group: 'Painel de Configurações' },
  { key: 'b_locations', label: 'Unidades', description: 'Unidades e endereços', panel: 'b', group: 'Painel de Configurações' },
  { key: 'b_professionals', label: 'Equipe', description: 'Cadastro e edição de profissionais (não inclui grades por profissional)', panel: 'b', group: 'Painel de Configurações' },
  { key: 'b_gestao', label: 'Gestão assistida', description: 'Horários, serviços e atendimentos temporários dos profissionais no escopo da secretária', panel: 'b', group: 'Gestão assistida (Painel B)' },
  { key: 'b_records', label: 'Prontuários', description: 'Schemas e modelos de prontuário', panel: 'b', group: 'Painel de Configurações' },
  { key: 'b_profile', label: 'Página pública', description: 'Perfil público e landing', panel: 'b', group: 'Painel de Configurações' },
  { key: 'b_integration_whatsapp', label: 'WhatsApp', description: 'Conexão e mensagens', panel: 'b', group: 'Integrações' },
  { key: 'b_integration_notifications', label: 'Notificações WhatsApp', description: 'Lembretes automáticos e aviso da agenda', panel: 'b', group: 'Integrações' },
  { key: 'b_integration_textos', label: 'Textos WhatsApp', description: 'Templates e overrides por evento', panel: 'b', group: 'Integrações' },
]

/** Ordem e agrupamento do painel de permissões (donos). */
export type SecretariadoPermissionSection = {
  id: string
  title: string
  description?: string
  /** Destaque visual — usado para gestão assistida. */
  highlight?: boolean
  keys: SecretariadoModuleKey[]
}

export const SECRETARIADO_PERMISSION_SECTIONS: SecretariadoPermissionSection[] = [
  {
    id: 'operacional-p',
    title: 'Painel Secretariado',
    description:
      'Operação do dia a dia — o que a pessoa vê ao entrar como secretariado: início, agenda, check-in, solicitações e relatórios operacionais.',
    keys: ['p_home', 'p_agenda', 'p_check_in', 'p_requests', 'p_consultas', 'p_reports', 'p_financeiro'],
  },
  {
    id: 'gestao-assistida',
    title: 'Gestão assistida',
    description:
      'No Painel de Configurações: horários, serviços e atendimentos temporários dos profissionais das unidades marcadas no passo 1.',
    highlight: true,
    keys: ['b_gestao'],
  },
  {
    id: 'estrutura-b',
    title: 'Painel de Configurações',
    description: 'Cadastros e estrutura do negócio: unidades, serviços, equipe, prontuários e página pública.',
    keys: [
      'b_home',
      'b_reports',
      'b_financeiro',
      'b_services',
      'b_locations',
      'b_professionals',
      'b_records',
      'b_profile',
    ],
  },
  {
    id: 'integracoes',
    title: 'Integrações',
    description: 'WhatsApp, lembretes automáticos e textos — cada item pode ser ligado ou desligado separadamente.',
    keys: ['b_integration_whatsapp', 'b_integration_notifications', 'b_integration_textos'],
  },
]

export const SECRETARIADO_MODULE_META_BY_KEY: Record<
  SecretariadoModuleKey,
  SecretariadoModuleMeta | undefined
> = Object.fromEntries(
  SECRETARIADO_MODULE_CATALOG.map((item) => [item.key, item]),
) as Record<SecretariadoModuleKey, SecretariadoModuleMeta | undefined>

/** Módulos configuráveis no painel (exclui hard deny). */
export function configurableSecretariadoModuleKeys(): SecretariadoModuleKey[] {
  return ALL_SECRETARIADO_MODULE_KEYS.filter((key) => !HARD_DENY_MODULES.has(key))
}

/** @deprecated Use isSecretariadoPathAllowed with permissions */
export const SECRETARIADO_ALLOWED_PREFIXES = [
  '/p/dashboard/agenda',
  '/p/dashboard/check-in',
  '/p/dashboard/requests',
] as const
