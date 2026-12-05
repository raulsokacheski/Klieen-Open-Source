import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { getBDashboardOwnerBusiness } from '@/lib/secretariado/b-dashboard-page'
import { getProntuarioSchemas } from '@/lib/actions/prontuario'
import { loadClinicalDocumentSettings } from '@/lib/clinical-documents/clinical-document-settings-load'
import { getCachedBusinessPlanSnapshot } from '@/lib/plans/cached-dashboard-plan'
import { PlanUpgradeNotice } from '@/components/plans/PlanUpgradeNotice'
import { CardGridSkeleton } from '@/components/skeletons'
import { RecordsManager } from './RecordsManager'

export const metadata = { title: 'Fichas — KLIEEN' }

function RecordsPageFallback() {
  return <CardGridSkeleton count={2} columns="1-2" />
}

export default async function BRecordsPage() {
  const business = await getBDashboardOwnerBusiness()
  if (!business) redirect('/home/register-business')

  const planCaps = await getCachedBusinessPlanSnapshot(business.id)
  if (!planCaps.features.prontuario) {
    return (
      <PlanUpgradeNotice
        title="Ficha clínica disponível a partir do plano Pro"
        description="Monte modelos de prontuário modulares para padronizar o atendimento da sua clínica."
        motivo="prontuario"
      />
    )
  }

  const [schemas, settingsResult] = await Promise.all([
    getProntuarioSchemas(),
    loadClinicalDocumentSettings(business.id),
  ])
  const defaultPaperSize =
    'settings' in settingsResult && settingsResult.settings
      ? settingsResult.settings.defaultPaperSize
      : 'a4'

  return (
    <Suspense fallback={<RecordsPageFallback />}>
      <RecordsManager
        schemas={schemas}
        defaultPaperSize={defaultPaperSize}
        readOnly={false}
      />
    </Suspense>
  )
}
