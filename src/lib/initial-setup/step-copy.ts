import type { LucideIcon } from 'lucide-react'
import { BellRing, CalendarRange, FileText, Globe, Link2, MessageCircle } from 'lucide-react'
import { PROFILE_CAMPAIGN_LINK_PATH } from '@/app/(b-dashboard)/b/dashboard/profile/profileTabUtils'
import type {
  InitialSetupCounts,
  InitialSetupStepId,
  InitialSetupStepStatus,
  InitialSetupState,
} from '@/lib/initial-setup/steps'

const GESTAO_HUB_HREF = '/b/dashboard/professionals/agenda-e-prontuario'

export type SetupStepPresentation = {
  description: string
  linkLabel: string
  bannerHint: string
}

export type SetupQuickLink = {
  id:
    | 'public_page'
    | 'whatsapp'
    | 'whatsapp_notifications'
    | 'whatsapp_texts'
    | 'campaign_link'
    | 'temporary_schedule'
  label: string
  description: string
  href: string
  icon: LucideIcon
  statusLabel: string
  ready: boolean
}

export type SetupQuickLinkGroupId = 'public_page' | 'whatsapp' | 'scheduling'

export type SetupQuickLinkGroup = {
  id: SetupQuickLinkGroupId
  title: string
  hint?: string
  links: SetupQuickLink[]
}
export type SetupQuickLinksOptions = {
  firstProfessionalId?: string | null
}
function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many
}

export function getSetupStepPresentation(
  stepId: InitialSetupStepId,
  counts: InitialSetupCounts,
  status: InitialSetupStepStatus,
): SetupStepPresentation {
  const isComplete = status === 'complete'

  switch (stepId) {
    case 'locations':
      if (isComplete) {
        return {
          description: 'Unidade principal configurada.',
          linkLabel: 'Ver unidades',
          bannerHint: 'Suas unidades já estão prontas. Abra para revisar quando quiser.',
        }
      }
      return {
        description:
          counts.locationsTotal > 0
            ? 'Complete endereço, telefone e localização da unidade principal e salve.'
            : 'Cadastre a unidade principal com endereço, telefone e localização no mapa.',
        linkLabel: 'Configurar unidades',
        bannerHint: 'Informe endereço, telefone e localização da unidade principal e salve.',
      }

    case 'services':
      if (isComplete) {
        return {
          description: `${counts.servicesCount} ${plural(counts.servicesCount, 'serviço cadastrado', 'serviços cadastrados')}.`,
          linkLabel: 'Gerenciar serviços',
          bannerHint: 'Seus serviços já estão cadastrados. Abra para editar ou adicionar novos.',
        }
      }
      return {
        description: 'Cadastre os tipos de consulta com nome, duração e preço (opcional).',
        linkLabel: 'Cadastrar serviços',
        bannerHint: 'Clique em Novo serviço e preencha nome e duração — preço é opcional.',
      }

    case 'professionals':
      if (isComplete) {
        return {
          description: `${counts.professionalsCount} ${plural(counts.professionalsCount, 'profissional na clínica', 'profissionais na clínica')}.`,
          linkLabel: 'Gerenciar equipe',
          bannerHint: 'Sua equipe já está cadastrada. Abra para editar ou convidar profissionais.',
        }
      }
      return {
        description: 'Adicione quem atende na clínica — pode ser você ou outros profissionais.',
        linkLabel: 'Cadastrar equipe',
        bannerHint: 'Clique em Novo profissional e cadastre quem atende na clínica.',
      }

    case 'gestao':
      if (isComplete) {
        return {
          description: 'Pelo menos um profissional com serviços ou horários configurados.',
          linkLabel: 'Gerenciar profissionais',
          bannerHint:
            'Gestão configurada. Ajuste horários e serviços quando quiser — não bloqueia o painel.',
        }
      }
      return {
        description:
          'Recomendado: vincule serviços e configure horários semanais ou temporários para o agendamento online.',
        linkLabel: 'Configurar gestão',
        bannerHint:
          'Opcional para acessar o painel. Horários e serviços só afetam a disponibilidade no site.',
      }
  }
}

export function getSetupQuickLinkGroups(
  counts: InitialSetupCounts,
  options: SetupQuickLinksOptions = {},
): SetupQuickLinkGroup[] {
  const { firstProfessionalId = null } = options
  const temporaryHref = firstProfessionalId
    ? `/b/dashboard/professionals/${firstProfessionalId}/manage?tab=temporary`
    : GESTAO_HUB_HREF
  const waConnected = counts.whatsappConnected
  const waBlockedLabel = 'Conecte o WhatsApp'

  return [
    {
      id: 'public_page',
      title: 'Página pública',
      hint: 'Como seus pacientes veem e agendam pela internet.',
      links: [
        {
          id: 'public_page',
          label: 'Perfil e aparência',
          description: 'Logo, descrição e visual do link de agendamento.',
          href: '/b/dashboard/profile?tab=geral',
          icon: Globe,
          ready: counts.publicPageReady,
          statusLabel: counts.publicPageReady ? 'Personalizada' : 'Pendente',
        },
      ],
    },
    {
      id: 'whatsapp',
      title: 'WhatsApp',
      hint: 'Conexão, lembretes automáticos e textos das mensagens.',
      links: [
        {
          id: 'whatsapp',
          label: 'Conexão',
          description: 'Vincule o número da clínica para enviar mensagens.',
          href: '/b/dashboard/integration',
          icon: MessageCircle,
          ready: waConnected,
          statusLabel: waConnected ? 'Conectado' : 'Não conectado',
        },
        {
          id: 'whatsapp_notifications',
          label: 'Notificações',
          description: 'Confirmações, lembretes e avisos da agenda.',
          href: '/b/dashboard/integration/whatsapp/notificacoes',
          icon: BellRing,
          ready: waConnected,
          statusLabel: waConnected ? 'Configurar' : waBlockedLabel,
        },
        {
          id: 'whatsapp_texts',
          label: 'Textos das mensagens',
          description: 'Templates e textos personalizados por tipo de aviso.',
          href: '/b/dashboard/integration/whatsapp/textos',
          icon: FileText,
          ready: waConnected,
          statusLabel: waConnected ? 'Personalizar' : waBlockedLabel,
        },
      ],
    },
    {
      id: 'scheduling',
      title: 'Agenda e divulgação',
      hint: 'Links promocionais e horários extras por data.',
      links: [
        {
          id: 'campaign_link',
          label: 'Link de campanha',
          description: 'Profissional, serviço e data fixos para redes e WhatsApp.',
          href: PROFILE_CAMPAIGN_LINK_PATH,
          icon: Link2,
          ready: counts.gestaoReady,
          statusLabel: counts.gestaoReady ? 'Pronto para gerar' : 'Após a gestão',
        },
        {
          id: 'temporary_schedule',
          label: 'Agendamento temporário',
          description: firstProfessionalId
            ? 'Horários por data que prevalecem sobre a agenda recorrente.'
            : 'Cadastre a equipe e abra a gestão de um profissional.',
          href: temporaryHref,
          icon: CalendarRange,
          ready: counts.gestaoReady,
          statusLabel: counts.gestaoReady ? 'Por profissional' : 'Após a equipe',
        },
      ],
    },
  ]
}

export type ChecklistHeaderCopy = {
  title: string
  subtitle: string
}

export function getChecklistHeaderCopy(
  state: InitialSetupState,
  welcome: boolean,
): ChecklistHeaderCopy {
  if (state.allComplete) {
    return {
      title: 'Sua clínica está pronta',
      subtitle:
        'Todas as etapas obrigatórias foram concluídas. Explore página pública, WhatsApp, campanhas e agenda nos atalhos abaixo.',
    }
  }

  if (welcome) {
    const essentialPending = state.essentialTotal - state.essentialCompletedCount
    if (essentialPending === 0) {
      return {
        title: 'Conta criada com sucesso',
        subtitle:
          'Sua clínica já está operacional. Use os atalhos abaixo para página pública, WhatsApp, campanhas e agenda.',
      }
    }
    return {
      title: 'Bem-vindo à KLIEEN',
      subtitle:
        'Conta criada! Conclua as 4 etapas abaixo para liberar o Painel do Profissional. Sua unidade principal já veio do cadastro.',
    }
  }

  return {
    title: 'Configure sua clínica para começar a agendar',
    subtitle:
      'Conclua as 4 etapas obrigatórias — unidades, serviços, equipe e gestão — para liberar o Painel do Profissional.',
  }
}

export function getSetupPageHeaderCopy(
  state: InitialSetupState,
  welcome: boolean,
): { title: string; subtitle: string } {
  const checklist = getChecklistHeaderCopy(state, welcome)

  return {
    title: 'Configuração inicial',
    subtitle: checklist.subtitle,
  }
}

export function getWelcomeBannerMessage(state: InitialSetupState): string | null {
  if (state.allComplete) return null

  const essentialPending = state.essentialTotal - state.essentialCompletedCount
  if (essentialPending > 0) {
    if (essentialPending === 1) {
      return 'Conta criada! Falta 1 etapa obrigatória para liberar o Painel do Profissional.'
    }
    return `Conta criada! Faltam ${essentialPending} etapas obrigatórias para liberar o Painel do Profissional.`
  }
  return null
}
