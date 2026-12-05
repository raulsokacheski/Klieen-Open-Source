import { ClipboardList } from 'lucide-react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/db-client/server'
import { getBDashboardOwnerBusiness } from '@/lib/secretariado/b-dashboard-page'
import { loadClinicalDocumentSettings } from '@/lib/clinical-documents/clinical-document-settings-load'
import { businessOwnerHasFeature } from '@/lib/plans/plan-gates'
import { PlanReadOnlyBanner } from '@/components/plans/PlanReadOnlyBanner'
import { ClinicalDocumentSettingsForm } from './ClinicalDocumentSettingsForm'

export const metadata = { title: 'Config. — Documentos clínicos' }

export default async function BConfigDocumentosClinicosPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const business = await getBDashboardOwnerBusiness()
  if (!business) redirect('/home/register-business')

  const hasProntuario = await businessOwnerHasFeature(business.id, 'prontuario')
  const settingsResult = await loadClinicalDocumentSettings(business.id)

  if ('error' in settingsResult || !settingsResult.settings) {
    return (
      <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 sm:gap-8">
        <p className="text-sm text-error">Não foi possível carregar as configurações.</p>
      </div>
    )
  }

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 sm:gap-8">
      <div className="rounded-3xl border border-outline-variant/50 bg-surface-container-lowest overflow-hidden shadow-[0_8px_20px_rgba(0,80,97,0.07)]">
        <div className="px-4 py-4 sm:px-6 sm:py-5 flex flex-col gap-4 sm:flex-row sm:items-center">
          <span className="flex items-center justify-center w-11 h-11 rounded-2xl bg-primary/10 text-primary shrink-0 self-start sm:self-auto">
            <ClipboardList className="w-5 h-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-extrabold tracking-widest text-outline uppercase mb-0.5">
              Configurações
            </p>
            <h1 className="text-base sm:text-lg font-extrabold text-on-surface leading-tight">
              Documentos clínicos
            </h1>
            <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
              Recibo, declaração, receita e ficha clínica — emissor, papel e textos padrão por especialidade.
            </p>
          </div>
        </div>
      </div>

      {!hasProntuario ? <PlanReadOnlyBanner motivo="prontuario" /> : null}

      <div className="rounded-3xl border border-outline-variant/50 bg-surface-container-lowest overflow-hidden shadow-[0_8px_20px_rgba(0,80,97,0.07)]">
        <div className="px-4 py-4 sm:px-6 border-b border-outline-variant/30 bg-surface-container-low/50">
          <h2 className="text-sm font-bold text-on-surface">Preferências de emissão</h2>
          <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
            Valores padrão usados ao gerar declarações e recibos no prontuário.
          </p>
        </div>
        <ClinicalDocumentSettingsForm
          businessId={business.id}
          initial={settingsResult.settings}
          readOnly={!hasProntuario}
        />
      </div>
    </div>
  )
}
