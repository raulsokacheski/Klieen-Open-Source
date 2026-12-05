import {
  Settings2,
  ClipboardList,
  CalendarDays,
} from 'lucide-react'
import { getPDashboardScope } from '@/lib/dashboard/p-dashboard-scope'
import {
  redirectIfNoPDashboardScope,
  redirectSecretariadoIfRestricted,
} from '@/lib/dashboard/p-dashboard-route-guards'
import {
  getBusinessProfessionalsProfileDisplayMap,
  getProfessionalDefaultCalendarViewMap,
  getProfessionalProntuarioSchemaIds,
} from '@/lib/actions/professionals'
import { getProntuarioSchemas } from '@/lib/actions/prontuario'
import { ReadOnlyDelegationNotice } from '@/components/dashboard/ReadOnlyDelegationNotice'
import { ProfessionalDefaultCalendarViewPanel } from './ProfessionalDefaultCalendarViewPanel'
import { ProfessionalProfilePanel } from './ProfessionalProfilePanel'
import { ThemePreferencePanel } from './ThemePreferencePanel'

export const metadata = { title: 'Configurações — Geral' }

export default async function PConfigGeralPage() {
  const [scope, schemas] = await Promise.all([
    getPDashboardScope(),
    getProntuarioSchemas(),
  ])

  redirectIfNoPDashboardScope(scope)
  await redirectSecretariadoIfRestricted(scope)

  const { businessId, linkedProf, ownedBusiness } = scope

  const defaultCalendarViewByProfessionalId = linkedProf
    ? { [linkedProf.professionalId]: linkedProf.default_calendar_view }
    : ownedBusiness
      ? await getProfessionalDefaultCalendarViewMap(businessId)
      : {}

  const activeSchemas = schemas.filter((s) => s.is_active)

  const schemaSelection = linkedProf
    ? await getProfessionalProntuarioSchemaIds(linkedProf.professionalId)
    : null

  const profileByProfessionalId = linkedProf
    ? {
        [linkedProf.professionalId]: {
          professionalName: linkedProf.professionalName,
          specialty: linkedProf.specialty,
          internalNotificationPhone: linkedProf.internalNotificationPhone,
          linkedUserEmail: linkedProf.linkedUserEmail,
        },
      }
    : ownedBusiness
      ? await getBusinessProfessionalsProfileDisplayMap(businessId)
      : {}

  return (
    <>
      <div className="rounded-3xl border border-outline-variant/50 bg-surface-container-lowest overflow-hidden shadow-[0_8px_20px_rgba(0,80,97,0.07)]">
        <div className="px-6 py-5 flex items-center gap-4">
          <span className="flex items-center justify-center w-11 h-11 rounded-2xl bg-primary/10 text-primary shrink-0">
            <Settings2 className="w-5 h-5" />
          </span>
          <div>
            <p className="text-[10px] font-extrabold tracking-widest text-outline uppercase mb-0.5">
              Configurações
            </p>
            <h1 className="text-lg font-extrabold text-on-surface leading-tight">Geral</h1>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Configurações gerais do seu perfil e do painel
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-3xl border border-outline-variant/50 bg-surface-container-lowest overflow-hidden shadow-[0_8px_20px_rgba(0,80,97,0.07)]">
          <div className="px-6 py-4 border-b border-outline-variant/30 bg-surface-container-low/50 flex items-center gap-3">
            <span className="flex items-center justify-center w-7 h-7 rounded-lg bg-primary/10 text-primary shrink-0">
              <CalendarDays className="w-3.5 h-3.5" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-on-surface">Agenda e Visualização</h2>
              <p className="text-xs text-on-surface-variant mt-0.5">
                {ownedBusiness && !linkedProf
                  ? 'Visualização padrão por profissional — use o seletor no topo do painel'
                  : 'Como a sua agenda abre no painel'}
              </p>
            </div>
          </div>
          <ProfessionalDefaultCalendarViewPanel
            initialDefaultCalendarViewByProfessionalId={defaultCalendarViewByProfessionalId}
          />
      </div>

      {linkedProf && (
        <div className="rounded-3xl border border-outline-variant/50 bg-surface-container-lowest overflow-hidden shadow-[0_8px_20px_rgba(0,80,97,0.07)]">
          <div className="px-6 py-4 border-b border-outline-variant/30 bg-surface-container-low/50 flex items-center gap-3">
            <span className="flex items-center justify-center w-7 h-7 rounded-lg bg-primary/10 text-primary shrink-0">
              <ClipboardList className="w-3.5 h-3.5" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-on-surface">Prontuário</h2>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Fichas disponíveis definidas pelo responsável do negócio
              </p>
            </div>
          </div>
          <div className="divide-y divide-outline-variant/20">
            <div className="px-6 py-4">
              <ReadOnlyDelegationNotice topic="fichas de prontuário" />
            </div>
            <div className="px-6 py-4">
              <p className="text-sm font-semibold text-on-surface mb-2">Fichas em uso</p>
              <ul className="text-sm text-on-surface-variant space-y-1.5 list-disc pl-5">
                {(schemaSelection === null
                  ? activeSchemas
                  : activeSchemas.filter((s) => schemaSelection.includes(s.id))
                ).map((s) => (
                  <li key={s.id}>{s.name}</li>
                ))}
              </ul>
              {activeSchemas.length === 0 && (
                <p className="text-sm text-on-surface-variant italic">Nenhum prontuário ativo cadastrado.</p>
              )}
            </div>
          </div>
        </div>
      )}

      <ProfessionalProfilePanel profileByProfessionalId={profileByProfessionalId} />

      <ThemePreferencePanel />
    </>
  )
}
