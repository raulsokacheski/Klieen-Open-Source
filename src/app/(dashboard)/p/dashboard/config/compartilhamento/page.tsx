import { Share2 } from 'lucide-react'
import { redirect } from 'next/navigation'
import { loadProfessionalCampaignLinkContext } from '@/lib/booking/professional-campaign-link-data'
import { getPDashboardScope } from '@/lib/dashboard/p-dashboard-scope'
import {
  redirectIfNoPDashboardScope,
  redirectSecretariadoIfRestricted,
} from '@/lib/dashboard/p-dashboard-route-guards'
import { PlanModulePage } from '@/components/plans/PlanModulePage'
import { ProfessionalCampaignLinkPanel } from './ProfessionalCampaignLinkPanel'

export const metadata = { title: 'Compartilhamento — Configurações' }

export default async function PConfigCompartilhamentoPage() {
  const scope = await getPDashboardScope()
  redirectIfNoPDashboardScope(scope)
  await redirectSecretariadoIfRestricted(scope)

  const [context] = await Promise.all([loadProfessionalCampaignLinkContext()])
  if (!context) redirect('/home/register-business')

  const { businessId } = scope
  const { businessSlug, scheduleOrigin, matrix } = context

  return (
    <PlanModulePage
      businessId={businessId}
      feature="landing_customization"
      title="Links de campanha disponíveis no plano Pro"
      description="Gere links personalizados com profissional, unidade e serviço pré-selecionados para redes sociais e materiais de divulgação."
    >
    <>
      <div className="rounded-3xl border border-outline-variant/50 bg-surface-container-lowest overflow-hidden shadow-[0_8px_20px_rgba(0,80,97,0.07)]">
        <div className="px-6 py-5 flex items-center gap-4">
          <span className="flex items-center justify-center w-11 h-11 rounded-2xl bg-primary/10 text-primary shrink-0">
            <Share2 className="w-5 h-5" />
          </span>
          <div>
            <p className="text-[10px] font-extrabold tracking-widest text-outline uppercase mb-0.5">
              Configurações
            </p>
            <h1 className="text-lg font-extrabold text-on-surface leading-tight">Compartilhamento</h1>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Links de agendamento para campanhas, redes sociais e materiais de divulgação
            </p>
          </div>
        </div>
      </div>

      <ProfessionalCampaignLinkPanel
        businessSlug={businessSlug}
        scheduleOrigin={scheduleOrigin}
        matrix={matrix}
      />
    </>
    </PlanModulePage>
  )
}
