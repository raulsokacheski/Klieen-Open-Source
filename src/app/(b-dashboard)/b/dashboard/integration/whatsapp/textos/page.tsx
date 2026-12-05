import Link from 'next/link'
import { MessageCircle, ArrowLeft } from 'lucide-react'
import { DashboardPageContainer } from '@/components/dashboard/DashboardPageContainer'
import {
  DashboardPageHeader,
  DashboardPageHeaderAvatar,
} from '@/components/dashboard/shared/DashboardPageHeader'
import { getBusinessBookingNotificationTemplates } from '@/lib/actions/business-booking-notifications'
import {
  checkManagedEvolutionAvailability,
  peekClientWhatsAppDeliveryEnabled,
} from '@/lib/actions/integrations'
import { IntegrationServiceUnavailableGate } from '../../IntegrationServiceUnavailableGate'
import { resolveBIntegrationPageContext } from '@/lib/secretariado/b-dashboard-context'
import { PlanModulePage } from '@/components/plans/PlanModulePage'
import { BusinessWhatsAppTemplatesForm } from './BusinessWhatsAppTemplatesForm'

export const metadata = { title: 'WhatsApp — Textos personalizados — Dashboard B' }

export default async function BWhatsappTemplateTextsPage() {
  const pageCtx = await resolveBIntegrationPageContext('b_integration_textos')
  if (!pageCtx) {
    return (
      <DashboardPageContainer className="min-w-0 gap-6 sm:gap-8">
        <p className="rounded-2xl border border-error/35 bg-error/10 px-4 py-3 text-sm text-error">
          Você não tem permissão para acessar esta página.
        </p>
      </DashboardPageContainer>
    )
  }

  const businessId = pageCtx.businessId

  const [templatesRes, canUseCustomTemplates, availability] = await Promise.all([
    getBusinessBookingNotificationTemplates(),
    peekClientWhatsAppDeliveryEnabled(),
    checkManagedEvolutionAvailability(),
  ])

  if ('error' in templatesRes) {
    return (
      <DashboardPageContainer className="min-w-0 gap-6 sm:gap-8">
        <p className="rounded-2xl border border-error/35 bg-error/10 px-4 py-3 text-sm text-error">
          {templatesRes.error}
        </p>
      </DashboardPageContainer>
    )
  }

  const serviceAvailable =
    'success' in availability && availability.success && availability.available

  return (
    <PlanModulePage
      businessId={businessId}
      feature="whatsapp_templates_edit"
      title="Editor de textos WhatsApp disponível no plano Pro"
      description="Personalize templates de mensagens transacionais e lembretes no plano Pro."
    >
    <DashboardPageContainer className="min-w-0 gap-6 sm:gap-8">
      <DashboardPageHeader
        avatar={
          <DashboardPageHeaderAvatar tone="primary" size={56}>
            <MessageCircle className="h-6 w-6 text-[#25D366]" />
          </DashboardPageHeaderAvatar>
        }
        title="Textos de WhatsApp"
        accent="Integrações · Mensagens"
        meta="Personalize o conteúdo das mensagens automáticas enviadas aos pacientes e profissionais."
      />

      <IntegrationServiceUnavailableGate initialAvailable={serviceAvailable}>
        <div className="flex items-center">
          <Link
            href="/b/dashboard/integration"
            className="inline-flex items-center gap-2 rounded-xl border border-outline-variant/35 bg-surface-container px-3 py-2 text-xs font-semibold text-on-surface transition hover:border-primary/40 hover:text-primary"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar para Integrações
          </Link>
        </div>

        <BusinessWhatsAppTemplatesForm
          rows={templatesRes.rows}
          canUseCustomTemplates={canUseCustomTemplates}
        />
      </IntegrationServiceUnavailableGate>
    </DashboardPageContainer>
    </PlanModulePage>
  )
}
