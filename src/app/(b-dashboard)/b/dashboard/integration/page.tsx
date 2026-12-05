import { redirect } from 'next/navigation'
import Link from 'next/link'
import { MessageCircle, FileText, BellRing } from 'lucide-react'
import { getEvolutionIntegrationPageState, checkManagedEvolutionAvailability } from '@/lib/actions/integrations'
import { getBusinessPlanCapabilities, hasPlanFeature } from '@/lib/plans/resolve-user-plan'
import { evolution } from '@/lib/messaging'
import { resolveBIntegrationPageContext } from '@/lib/secretariado/b-dashboard-context'
import { redirectLinkedSecretariadoFallback } from '@/lib/dashboard/secretariado-path-guard'
import { DashboardPageContainer } from '@/components/dashboard/DashboardPageContainer'
import {
  DashboardPageHeader,
  DashboardPageHeaderAvatar,
} from '@/components/dashboard/shared/DashboardPageHeader'
import { EvolutionIntegrationCard } from './WhatsAppIntegrationCard'
import { IntegrationServiceUnavailableGate } from './IntegrationServiceUnavailableGate'
import { BSetupWizardStepBannerGate } from '@/components/dashboard/b-setup-wizard/BSetupWizardStepBannerGate'

export const metadata = { title: 'WhatsApp — Integrações — KLIEEN' }

export default async function BIntegrationPage() {
  const pageCtx = await resolveBIntegrationPageContext('b_integration_whatsapp')
  if (!pageCtx) return await redirectLinkedSecretariadoFallback()

  const businessId = pageCtx.businessId

  const { integration, clientWhatsAppConnected } = await getEvolutionIntegrationPageState()
  const managedAvailable = await evolution.isManagedEvolutionConfigured()
  const availability = await checkManagedEvolutionAvailability()
  const serviceAvailable =
    'success' in availability && availability.success && availability.available
  const planCaps = await getBusinessPlanCapabilities(businessId)
  const canUseOwnEvolution = hasPlanFeature(planCaps, 'whatsapp_evolution_own')

  return (
    <DashboardPageContainer className="min-w-0 gap-6 sm:gap-8">
      <BSetupWizardStepBannerGate />
      <DashboardPageHeader
        avatar={
          <DashboardPageHeaderAvatar tone="primary" size={56}>
            <MessageCircle className="h-6 w-6 text-[#25D366]" />
          </DashboardPageHeaderAvatar>
        }
        title="WhatsApp"
        accent="Integrações · Operação"
        meta="Conexão, notificações automáticas e mensagens"
      />

      <IntegrationServiceUnavailableGate initialAvailable={serviceAvailable}>
        <EvolutionIntegrationCard
          initial={integration}
          initialClientConnected={clientWhatsAppConnected}
          managedAvailable={managedAvailable}
          canUseOwnEvolution={canUseOwnEvolution}
        />

        <section className="rounded-2xl border border-outline-variant/35 bg-surface-container-lowest p-4 shadow-sm">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-on-surface">Notificações WhatsApp</p>
              <p className="text-xs text-on-surface-variant">
                Lembretes automáticos ao paciente, aviso da agenda para profissionais e configuração por nome.
              </p>
            </div>
            <Link
              href="/b/dashboard/integration/whatsapp/notificacoes"
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-outline-variant/35 bg-surface-container px-3 py-2 text-xs font-semibold text-on-surface transition hover:border-primary/40 hover:text-primary"
            >
              <BellRing className="h-4 w-4" />
              Abrir notificações
            </Link>
          </div>
        </section>

        <section className="rounded-2xl border border-outline-variant/35 bg-surface-container-lowest p-4 shadow-sm">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-on-surface">Textos de WhatsApp</p>
              <p className="text-xs text-on-surface-variant">
                Customize seus templates por evento. Seus textos valem quando o envio pelo WhatsApp da clínica estiver ativo.
              </p>
            </div>
            <Link
              href="/b/dashboard/integration/whatsapp/textos"
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-outline-variant/35 bg-surface-container px-3 py-2 text-xs font-semibold text-on-surface transition hover:border-primary/40 hover:text-primary"
            >
              <FileText className="h-4 w-4" />
              Abrir editor de textos
            </Link>
          </div>
        </section>
      </IntegrationServiceUnavailableGate>
    </DashboardPageContainer>
  )
}
