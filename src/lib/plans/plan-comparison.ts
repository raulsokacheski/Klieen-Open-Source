import { PLAN_CATALOG } from './catalog'
import { PLAN_SLUGS } from './types'
import type { PlanFeatureKey, PlanLimitKey, PlanSlug } from './types'

/** Valor de uma célula do comparativo: presença (boolean) ou rótulo (limite/numérico). */
export type PlanComparisonValue = boolean | string

export type PlanComparisonRow = {
  label: string
  hint?: string
  values: Record<PlanSlug, PlanComparisonValue>
}

export type PlanComparisonGroup = {
  title: string
  rows: PlanComparisonRow[]
}

/** Linha alimentada por um flag de feature do catálogo (mantém o comparativo em sincronia com o seed). */
function featureRow(label: string, key: PlanFeatureKey, hint?: string): PlanComparisonRow {
  const values = {} as Record<PlanSlug, PlanComparisonValue>
  for (const slug of PLAN_SLUGS) {
    values[slug] = PLAN_CATALOG[slug].features[key]
  }
  return { label, hint, values }
}

/** Linha de limite: número do catálogo, “Ilimitado”, ou “Sob medida” (Enterprise). */
function limitRow(label: string, key: PlanLimitKey, hint?: string): PlanComparisonRow {
  const values = {} as Record<PlanSlug, PlanComparisonValue>
  for (const slug of PLAN_SLUGS) {
    if (slug === 'enterprise') {
      values[slug] = 'Sob medida'
      continue
    }
    const limit = PLAN_CATALOG[slug].limits[key]
    values[slug] = limit === null ? 'Ilimitado' : String(limit)
  }
  return { label, hint, values }
}

/** Linha com o mesmo valor para todos os planos (base comum). */
function sharedRow(label: string, value: PlanComparisonValue, hint?: string): PlanComparisonRow {
  const values = {} as Record<PlanSlug, PlanComparisonValue>
  for (const slug of PLAN_SLUGS) values[slug] = value
  return { label, hint, values }
}

/** Linha verdadeira apenas para os slugs informados (ex.: exclusivo do Apoiador). */
function onlyForRow(label: string, slugs: PlanSlug[], hint?: string): PlanComparisonRow {
  const allowed = new Set(slugs)
  const values = {} as Record<PlanSlug, PlanComparisonValue>
  for (const slug of PLAN_SLUGS) values[slug] = allowed.has(slug)
  return { label, hint, values }
}

/**
 * Matriz de comparação dos planos, derivada de PLAN_CATALOG — fonte única de verdade.
 * Ao alterar limites/features no catálogo, a tabela acompanha automaticamente.
 */
export function getPlanComparisonMatrix(): PlanComparisonGroup[] {
  return [
    {
      title: 'Limites de operação (por negócio)',
      rows: [
        sharedRow('Negócios na conta', 'Ilimitados', 'Cada negócio tem plano e cobrança próprios'),
        limitRow('Profissionais', 'max_professionals'),
        limitRow('Secretariado', 'max_secretaries'),
        limitRow('Unidades de atendimento', 'max_locations'),
      ],
    },
    {
      title: 'Agenda & agendamento',
      rows: [
        sharedRow('Agenda visual (dia e semana)', true),
        sharedRow('Link público de agendamento', true),
        sharedRow('Agendamentos confirmados ilimitados', true),
      ],
    },
    {
      title: 'Prontuário & atendimento',
      rows: [featureRow('Ficha clínica e prontuário customizável', 'prontuario')],
    },
    {
      title: 'Comunicação por WhatsApp',
      rows: [
        featureRow('Lembretes automáticos', 'advance_reminders'),
        featureRow('Retornos pós-consulta', 'return_reminders'),
        featureRow(
          'Mensagens transacionais',
          'whatsapp_transactional_submitted',
          'Pedido, confirmação, cancelamento e reagendamento',
        ),
        featureRow('Editar os textos das mensagens', 'whatsapp_templates_edit'),
        featureRow('WhatsApp com número próprio', 'whatsapp_evolution_own'),
        featureRow('Prévia da agenda por WhatsApp', 'whatsapp_agenda_preview'),
      ],
    },
    {
      title: 'Página pública',
      rows: [
        featureRow(
          'Landing customizada',
          'landing_customization',
          'Cores, textos, galeria, vídeos e links de campanha',
        ),
      ],
    },
    {
      title: 'Gestão & finanças',
      rows: [
        featureRow('Financeiro e lançamentos', 'financeiro_basico'),
        featureRow('Financeiro avançado', 'financeiro_avancado'),
        featureRow('Relatórios operacionais', 'relatorios'),
        featureRow('Multiconsultório (visão unificada)', 'multiconsultorio'),
      ],
    },
    {
      title: 'Suporte',
      rows: [
        sharedRow('Central de ajuda', true),
        onlyForRow('Grupo Dev — acesso direto à equipe de desenvolvimento', ['apoiador']),
        onlyForRow('Escopo e limites personalizados por contrato', ['enterprise']),
        onlyForRow('Condições comerciais sob consulta', ['enterprise']),
      ],
    },
  ]
}
