import type { PlanCatalogEntry, PlanSlug, PlanFeatureKey } from './types'
import { PLAN_CATALOG, PLAN_CATALOG_LIST, getPublicPlanCatalogList } from './catalog'

export type PlanMarketingContent = {
  tagline: string
  idealFor: string
  highlights: string[]
  includes: string[]
}

const MARKETING_BY_SLUG: Record<PlanSlug, Omit<PlanMarketingContent, 'includes'>> = {
  gratis: {
    tagline: 'Agenda e agendamento online para começar sem custo.',
    idealFor: 'Profissional solo que quer organizar a rotina e ter um link público de agendamento.',
    highlights: [
      'Agenda visual com visão do dia e da semana',
      'Link público para o paciente marcar horário online',
      'Agendamentos confirmados ilimitados',
      '1 profissional e 1 unidade por negócio',
      'Crie quantos negócios quiser — cada um com plano próprio',
      'Suporte pela central de ajuda',
    ],
  },
  basico: {
    tagline: 'Ficha clínica e avisos WhatsApp com textos padrão do KLIEEN.',
    idealFor: 'Consultório pequeno que quer prontuário e confirmações automáticas sem personalizar mensagens.',
    highlights: [
      'Ficha clínica e prontuário customizável',
      'Lembretes e WhatsApp transacional (textos padrão KLIEEN)',
      'Convite e cadastro de até 2 profissionais',
      'Até 2 unidades de atendimento',
      'Financeiro básico e lançamentos',
      'Assinatura por negócio — pague só onde precisa',
    ],
  },
  pro: {
    tagline: 'Personalize landing, mensagens e relatórios — recomendado.',
    idealFor: 'Quem quer a cara do consultório na página pública e controle total das comunicações.',
    highlights: [
      'Landing customizada: cores, textos, galeria e vídeos',
      'Editar templates de mensagens WhatsApp',
      'WhatsApp próprio ou central KLIEEN',
      'Relatórios operacionais e financeiro avançado',
      'Até 5 profissionais e 5 unidades por negócio',
    ],
  },
  clinica: {
    tagline: 'Tudo do Pro com escala para clínicas com equipe maior.',
    idealFor: 'Clínicas com recepção, vários profissionais e múltiplas unidades na mesma operação.',
    highlights: [
      'Todos os recursos do plano Pro incluídos',
      'Até 10 profissionais e 10 unidades por negócio',
      'Multiconsultório com visão unificada da operação',
      'Ideal para coordenação de equipe e gestão',
    ],
  },
  apoiador: {
    tagline: 'Acesso direto ao grupo Dev — ajude a construir o KLIEEN.',
    idealFor: 'Parceiros e early adopters que querem conversar com a equipe de desenvolvimento e influenciar o produto.',
    highlights: [
      'Acesso ao grupo Dev para feedback, melhorias e priorização',
      'Todos os recursos do plano Pro incluídos',
      'Até 20 profissionais e 20 unidades por negócio',
      'Canal direto com quem desenvolve o sistema',
      'Prioridade em sugestões e roadmap',
    ],
  },
  enterprise: {
    tagline: 'Plano sob medida — escopo, limites e condições definidos em conversa.',
    idealFor: 'Redes, franquias e operações que precisam de escala ou integrações além dos planos padrão.',
    highlights: [
      'Limites de profissionais e unidades ajustados ao seu contrato',
      'Recursos do Pro incluídos como base — extensível conforme necessidade',
      'Condições comerciais e SLA definidos em proposta',
      'Acompanhamento dedicado da equipe KLIEEN',
      'Ideal para múltiplos negócios ou requisitos específicos',
    ],
  },
}

const UPGRADE_CONTEXT_MESSAGES: Record<string, { title: string; description: string }> = {
  relatorios: {
    title: 'Relatórios operacionais estão no plano Pro',
    description: 'Compare os planos abaixo e veja o que muda ao fazer upgrade para acompanhar indicadores da operação.',
  },
  financeiro: {
    title: 'Financeiro disponível a partir do plano Pro',
    description: 'Lançamentos, controle financeiro, recursos avançados e relatórios entram no Pro.',
  },
  prontuario: {
    title: 'Ficha clínica e prontuário estão no plano Pro',
    description: 'Monte fichas customizadas e registre atendimentos a partir do plano Pro.',
  },
  whatsapp: {
    title: 'Notificações WhatsApp a partir do plano Pro',
    description: 'Lembretes, mensagens transacionais e personalização de textos no Pro.',
  },
  landing: {
    title: 'Landing personalizada disponível no plano Pro',
    description: 'Customize cores, textos, galeria e vídeos da sua página institucional no Pro.',
  },
  professionals: {
    title: 'Mais profissionais exigem upgrade de plano',
    description: 'Cada plano tem um limite de profissionais. Veja qual tier atende o tamanho da sua equipe.',
  },
  locations: {
    title: 'Mais unidades exigem upgrade de plano',
    description: 'Cadastre unidades adicionais conforme o limite do seu plano ou faça upgrade.',
  },
  scale: {
    title: 'Limite do plano atingido',
    description: 'Nada do que você já criou será apagado. Faça upgrade para continuar expandindo.',
  },
  novo_negocio: {
    title: 'Escolha o plano ideal para o seu negócio',
    description:
      'Cada negócio tem assinatura própria. Compare os planos e assine pelo checkout seguro quando estiver pronto.',
  },
}

export function buildPlanMarketingBullets(entry: PlanCatalogEntry): string[] {
  const items: string[] = []
  const { limits, features } = entry
  const slug = entry.slug

  const prof = limits.max_professionals
  const loc = limits.max_locations
  const sec = limits.max_secretaries
  items.push(
    `${prof ?? 'Ilimitados'} profissional${prof === 1 ? '' : 'is'} · ${loc ?? 'Ilimitadas'} unidade${loc === 1 ? '' : 's'} por negócio`,
  )
  if (sec === 0) {
    items.push('Sem secretariado no plano')
  } else if (sec === null) {
    items.push('Secretariado ilimitado')
  } else {
    items.push(`${sec} de secretariado`)
  }
  items.push('Negócios ilimitados na conta — plano e cobrança por negócio')
  items.push('Agendamentos confirmados ilimitados')
  items.push('Agenda online e link público de agendamento')

  if (features.prontuario) items.push('Ficha clínica e prontuário')
  if (features.advance_reminders) items.push('Lembretes automáticos WhatsApp')
  if (features.return_reminders) items.push('Retornos pós-consulta e relatório')
  if (features.whatsapp_transactional_submitted) {
    items.push('WhatsApp transacional (pedido, confirmação, cancelamento, reagendamento)')
  }
  if (features.financeiro_basico) items.push('Financeiro básico e lançamentos')
  if (features.financeiro_avancado) items.push('Financeiro avançado')
  if (features.landing_customization) items.push('Landing customizada e links de campanha')
  if (features.whatsapp_templates_edit) items.push('Editar templates de mensagens')
  if (features.whatsapp_agenda_preview) items.push('Prévia da agenda por WhatsApp')
  if (features.whatsapp_evolution_own) items.push('WhatsApp com número próprio')
  if (features.relatorios) items.push('Relatórios operacionais')
  if (features.multiconsultorio) items.push('Multiconsultório')
  if (slug === 'apoiador') items.push('Acesso ao grupo Dev para melhorias do sistema')
  if (slug === 'enterprise') items.push('Escopo e limites personalizados (sob consulta)')

  items.push('Suporte pela central de ajuda')
  return items
}

export function getPlanMarketingContent(slug: PlanSlug): PlanMarketingContent {
  const entry = PLAN_CATALOG[slug]
  const marketing = MARKETING_BY_SLUG[slug]
  return {
    ...marketing,
    includes: buildPlanMarketingBullets(entry),
  }
}

export function getPlanMarketingContentList(): Array<PlanCatalogEntry & PlanMarketingContent> {
  return PLAN_CATALOG_LIST.map((entry) => ({
    ...entry,
    ...getPlanMarketingContent(entry.slug),
  }))
}

/** Lista de marketing só com planos em oferta pública (sem Básico oculto). */
export function getPublicPlanMarketingContentList(): Array<PlanCatalogEntry & PlanMarketingContent> {
  return getPublicPlanCatalogList().map((entry) => ({
    ...entry,
    ...getPlanMarketingContent(entry.slug),
  }))
}

export function getUpgradeContextMessage(motivo: string | null | undefined): {
  title: string
  description: string
} | null {
  if (!motivo) return null
  const key = motivo.trim().toLowerCase()
  return UPGRADE_CONTEXT_MESSAGES[key] ?? null
}

export function buildPlanUpgradeHref(motivo?: string | null, businessId?: string | null): string {
  const params = new URLSearchParams()
  if (motivo?.trim()) params.set('motivo', motivo.trim().toLowerCase())
  if (businessId?.trim()) params.set('businessId', businessId.trim())
  const qs = params.toString()
  return qs ? `/planos?${qs}` : '/planos'
}

export function getMotivoForPlanFeature(feature: PlanFeatureKey): string {
  switch (feature) {
    case 'prontuario':
      return 'prontuario'
    case 'financeiro_basico':
    case 'financeiro_avancado':
      return 'financeiro'
    case 'relatorios':
      return 'relatorios'
    case 'landing_customization':
      return 'landing'
    case 'professional_invite':
      return 'professionals'
    case 'advance_reminders':
    case 'return_reminders':
    case 'whatsapp_transactional_submitted':
    case 'whatsapp_transactional_accepted':
    case 'whatsapp_transactional_cancelled':
    case 'whatsapp_transactional_rescheduled':
    case 'whatsapp_agenda_preview':
    case 'whatsapp_templates_edit':
    case 'whatsapp_evolution_own':
      return 'whatsapp'
    case 'multiconsultorio':
      return 'scale'
    default:
      return 'scale'
  }
}
