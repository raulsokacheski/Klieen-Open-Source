import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft, BellRing } from 'lucide-react'
import { DashboardPageContainer } from '@/components/dashboard/DashboardPageContainer'
import {
  DashboardPageHeader,
  DashboardPageHeaderAvatar,
} from '@/components/dashboard/shared/DashboardPageHeader'
import { resolveBIntegrationPageContext } from '@/lib/secretariado/b-dashboard-context'
import { redirectLinkedSecretariadoFallback } from '@/lib/dashboard/secretariado-path-guard'
import { checkManagedEvolutionAvailability } from '@/lib/actions/integrations'
import { getAdvanceReminderSettings } from '@/lib/actions/advance-reminders'
import { getReturnReminderSettings } from '@/lib/actions/return-reminders'
import { getProfessionalWhatsAppNotificationRows, getTransactionalWhatsAppSettings } from '@/lib/actions/whatsapp-notifications'
import { IntegrationServiceUnavailableGate } from '../../IntegrationServiceUnavailableGate'
import { AdvanceRemindersSettingsCard } from '../../AdvanceRemindersSettingsCard'
import { ReturnRemindersSettingsCard } from '../../ReturnRemindersSettingsCard'
import { ProfessionalWhatsAppNotificationsList } from './ProfessionalWhatsAppNotificationsList'
import { TransactionalWhatsAppNotificationsCard } from './TransactionalWhatsAppNotificationsCard'
import { PlanUpgradeNotice } from '@/components/plans/PlanUpgradeNotice'
import { getBusinessPlanCapabilities, hasPlanFeature } from '@/lib/plans/resolve-user-plan'
import { hasAnyWhatsAppNotificationFeature } from '@/lib/plans/dashboard-plan-utils'

export const metadata = { title: 'Notificações WhatsApp — Integrações — KLIEEN' }

export default async function BWhatsappNotificationsPage() {
  const pageCtx = await resolveBIntegrationPageContext('b_integration_notifications')
  if (!pageCtx) return await redirectLinkedSecretariadoFallback()

  const businessId = pageCtx.businessId
  const planCaps = await getBusinessPlanCapabilities(businessId)
  if (!hasAnyWhatsAppNotificationFeature(planCaps.features)) {
    return (
      <DashboardPageContainer className="min-w-0 gap-6 sm:gap-8">
        <PlanUpgradeNotice
          title="Notificações WhatsApp disponíveis a partir do plano Pro"
          description="Ative lembretes automáticos e mensagens transacionais de agendamento para seus pacientes."
          motivo="whatsapp"
        />
      </DashboardPageContainer>
    )
  }

  const canAdvanceReminders = hasPlanFeature(planCaps, 'advance_reminders')
  const canReturnReminders = hasPlanFeature(planCaps, 'return_reminders')
  const canAgendaPreview = hasPlanFeature(planCaps, 'whatsapp_agenda_preview')
  const canTransactional =
    planCaps.features.whatsapp_transactional_submitted ||
    planCaps.features.whatsapp_transactional_accepted ||
    planCaps.features.whatsapp_transactional_cancelled ||
    planCaps.features.whatsapp_transactional_rescheduled

  const [advanceReminderSettings, returnReminderSettings, professionalsRes, transactionalSettings, availability] = await Promise.all([
    getAdvanceReminderSettings(),
    getReturnReminderSettings(),
    getProfessionalWhatsAppNotificationRows(),
    getTransactionalWhatsAppSettings(),
    checkManagedEvolutionAvailability(),
  ])

  const serviceAvailable =
    'success' in availability && availability.success && availability.available

  if ('error' in professionalsRes) {
    return (
      <DashboardPageContainer className="min-w-0 gap-6 sm:gap-8">
        <p className="rounded-2xl border border-error/35 bg-error/10 px-4 py-3 text-sm text-error">
          {professionalsRes.error}
        </p>
      </DashboardPageContainer>
    )
  }

  return (
    <DashboardPageContainer className="min-w-0 gap-6 sm:gap-8">
      <DashboardPageHeader
        avatar={
          <DashboardPageHeaderAvatar tone="primary" size={56}>
            <BellRing className="h-6 w-6 text-primary" />
          </DashboardPageHeaderAvatar>
        }
        title="Notificações WhatsApp"
        accent="Integrações · Lembretes e avisos"
        meta="Configure mensagens transacionais, lembretes automáticos e avisos por profissional."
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

        {canTransactional && transactionalSettings ? (
          <TransactionalWhatsAppNotificationsCard initial={transactionalSettings} />
        ) : null}

        {canAdvanceReminders && advanceReminderSettings ? (
          <AdvanceRemindersSettingsCard
            initial={advanceReminderSettings}
            canEditAgendaPreview={canAgendaPreview}
          />
        ) : null}

        {canReturnReminders && returnReminderSettings ? (
          <ReturnRemindersSettingsCard initial={returnReminderSettings} />
        ) : canAdvanceReminders ? (
          <ReturnRemindersSettingsCard
            initial={{
              return_reminders_enabled: false,
              return_reminder_whatsapp_enabled: false,
              return_reminder_default_interval_months: 6,
              return_reminder_intervals: [1, 3, 6, 12],
            }}
            canEdit={false}
          />
        ) : null}

        {canTransactional || canAdvanceReminders || canReturnReminders ? (
          <ProfessionalWhatsAppNotificationsList
            initialRows={professionalsRes}
            canEditTransactional={canTransactional}
            canEditAgendaPreview={canAgendaPreview}
            canEditReturnReminders={canReturnReminders}
          />
        ) : null}
      </IntegrationServiceUnavailableGate>
    </DashboardPageContainer>
  )
}
