import type { LucideIcon } from 'lucide-react'
import {
  Building2,
  BriefcaseBusiness,
  UserCircle2,
  CalendarClock,
} from 'lucide-react'

export type InitialSetupStepId =
  | 'locations'
  | 'services'
  | 'professionals'
  | 'gestao'

export type InitialSetupCounts = {
  /** Unidades cadastradas (a principal vem do cadastro do negócio). */
  locationsTotal: number
  /** Unidade principal revisada e salva com dados mínimos. */
  mainLocationConfigured: boolean
  servicesCount: number
  professionalsCount: number
  /** Pelo menos um profissional com serviços ou horário ativo (checklist; não bloqueia o painel). */
  gestaoReady: boolean
  /** Status visual dos atalhos opcionais (não contam no progresso). */
  publicPageReady: boolean
  whatsappConnected: boolean
}

export type InitialSetupStep = {
  id: InitialSetupStepId
  label: string
  description: string
  href: string
  icon: LucideIcon
  essential: boolean
  isComplete: (status: InitialSetupCounts) => boolean
}

export const INITIAL_SETUP_STEPS: InitialSetupStep[] = [
  {
    id: 'locations',
    label: 'Unidades',
    description:
      'Sua unidade principal já foi criada no cadastro. Abra-a, confira endereço, telefone e mapa, e salve para concluir esta etapa.',
    href: '/b/dashboard/locations',
    icon: Building2,
    essential: true,
    isComplete: (s) => s.mainLocationConfigured,
  },
  {
    id: 'services',
    label: 'Serviços',
    description: 'Cadastre os tipos de consulta com nome, duração e preço.',
    href: '/b/dashboard/services',
    icon: BriefcaseBusiness,
    essential: true,
    isComplete: (s) => s.servicesCount > 0,
  },
  {
    id: 'professionals',
    label: 'Equipe',
    description: 'Adicione quem atende na clínica — pode ser você ou outros profissionais.',
    href: '/b/dashboard/professionals',
    icon: UserCircle2,
    essential: true,
    isComplete: (s) => s.professionalsCount > 0,
  },
  {
    id: 'gestao',
    label: 'Gestão',
    description:
      'Recomendado: vincule serviços e configure horários semanais ou temporários para liberar o agendamento online.',
    href: '/b/dashboard/professionals/agenda-e-prontuario',
    icon: CalendarClock,
    essential: false,
    isComplete: (s) => s.gestaoReady,
  },
]

export type InitialSetupStepStatus = 'complete' | 'current' | 'pending'

export type InitialSetupResolvedStep = InitialSetupStep & {
  status: InitialSetupStepStatus
  stepNumber: number
}

export type InitialSetupState = {
  steps: InitialSetupResolvedStep[]
  currentStepIndex: number
  completedCount: number
  totalSteps: number
  progressPct: number
  /** Unidades + serviços + equipe — mínimo para agendar e Painel P. Gestão é recomendada, não bloqueia. */
  coreComplete: boolean
  allComplete: boolean
  essentialCompletedCount: number
  essentialTotal: number
}

export function resolveInitialSetupState(counts: InitialSetupCounts): InitialSetupState {
  const completedFlags = INITIAL_SETUP_STEPS.map((step) => step.isComplete(counts))
  const completedCount = completedFlags.filter(Boolean).length
  const totalSteps = INITIAL_SETUP_STEPS.length

  const essentialSteps = INITIAL_SETUP_STEPS.filter((s) => s.essential)
  const essentialCompletedCount = essentialSteps.filter((s) => s.isComplete(counts)).length
  const essentialTotal = essentialSteps.length
  const coreComplete = essentialCompletedCount >= essentialTotal
  const allComplete = completedCount >= totalSteps

  const firstIncompleteIndex = completedFlags.findIndex((done) => !done)
  const currentStepIndex = firstIncompleteIndex === -1 ? totalSteps - 1 : firstIncompleteIndex

  const steps: InitialSetupResolvedStep[] = INITIAL_SETUP_STEPS.map((step, index) => {
    const done = completedFlags[index]!
    let status: InitialSetupStepStatus = 'pending'
    if (done) status = 'complete'
    else if (index === currentStepIndex) status = 'current'
    return { ...step, status, stepNumber: index + 1 }
  })

  return {
    steps,
    currentStepIndex,
    completedCount,
    totalSteps,
    progressPct: Math.round((completedCount / totalSteps) * 100),
    coreComplete,
    allComplete,
    essentialCompletedCount,
    essentialTotal,
  }
}

export function isCoreSetupComplete(counts: InitialSetupCounts): boolean {
  return resolveInitialSetupState(counts).coreComplete
}

export function isFullSetupComplete(counts: InitialSetupCounts): boolean {
  return resolveInitialSetupState(counts).allComplete
}
