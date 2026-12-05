import { redirect } from 'next/navigation'
import { Clock } from 'lucide-react'
import { getPDashboardScope } from '@/lib/dashboard/p-dashboard-scope'
import {
  redirectIfNoPDashboardScope,
  redirectSecretariadoIfRestricted,
} from '@/lib/dashboard/p-dashboard-route-guards'
import {
  getProfessionalSchedule,
  getProfessionalScheduleOverview,
  type ProfessionalScheduleOverviewBlock,
} from '@/lib/actions/professionals'
import { getLocations } from '@/lib/actions/locations'
import { createClient } from '@/lib/db-client/server'
import { MyScheduleClient } from '../../my-schedule/MyScheduleClient'
import { MyScheduleReadOnlyClient } from '../../my-schedule/MyScheduleReadOnlyClient'

export const metadata = { title: 'Meus Horários — KLIEEN' }

export default async function ConfigMySchedulePage() {
  const scope = await getPDashboardScope()
  redirectIfNoPDashboardScope(scope)
  await redirectSecretariadoIfRestricted(scope)

  const { businessId, linkedProf, ownedBusiness } = scope

  const supabase = await createClient()

  let firstProfId: string | null = linkedProf?.professionalId ?? null

  const [locations] = await Promise.all([
    getLocations(businessId),
    ...(firstProfId || !scope.ownedBusiness
      ? []
      : [
          supabase
            .from('business_professionals')
            .select('id')
            .eq('business_id', businessId)
            .eq('is_active', true)
            .order('name', { ascending: true })
            .limit(1)
            .then(({ data }) => {
              firstProfId = data?.[0]?.id ?? null
            }),
        ]),
  ])

  const firstLocationId = locations[0]?.id ?? null
  const initialSchedule = firstProfId
    ? await getProfessionalSchedule(firstProfId, firstLocationId ?? undefined)
    : []

  const allowEditOnProPanel = !linkedProf && !!ownedBusiness
  const canManageInBusinessPanel = !!ownedBusiness

  let initialScheduleBlocks: ProfessionalScheduleOverviewBlock[] = []
  let initialScheduleOverviewError: string | null = null
  if (firstProfId && !allowEditOnProPanel) {
    const overview = await getProfessionalScheduleOverview(firstProfId)
    if ('error' in overview) {
      initialScheduleOverviewError = overview.error
    } else {
      initialScheduleBlocks = overview.blocks
    }
  }

  return (
    <>
      <div className="mb-2 sm:mb-4">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-on-surface tracking-tight flex items-center gap-2.5 sm:gap-3">
          <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl gradient-primary flex items-center justify-center shadow-ambient">
            <Clock className="w-4 h-4 sm:w-5 sm:h-5 text-on-primary" />
          </span>
          Meus Horários
        </h1>
        <p className="text-on-surface-variant text-sm mt-2 max-w-3xl leading-relaxed">
          {allowEditOnProPanel ? (
            <>
              Configure os dias e horários de trabalho por unidade. Horários individuais sobrepõem o
              horário padrão do estabelecimento.
            </>
          ) : (
            <>
              Consulte em quais unidades e horários este profissional está cadastrado na agenda.
              Para alterações, fale com o dono do negócio.
            </>
          )}
        </p>
      </div>

      {allowEditOnProPanel ? (
        <MyScheduleClient
          locations={locations}
          initialLocationId={firstLocationId}
          initialSchedule={initialSchedule}
        />
      ) : (
        <MyScheduleReadOnlyClient
          initialBlocks={initialScheduleBlocks}
          initialLoadError={initialScheduleOverviewError}
          canManageInBusinessPanel={canManageInBusinessPanel}
        />
      )}
    </>
  )
}
