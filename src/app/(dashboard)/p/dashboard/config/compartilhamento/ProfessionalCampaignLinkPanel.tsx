'use client'

import { Link2 } from 'lucide-react'
import { useProfessionalFilter } from '@/app/(dashboard)/ProfessionalFilterContext'
import { CampaignLinkGenerator } from '@/app/(b-dashboard)/b/dashboard/profile/CampaignLinkGenerator'
import type { CampaignLinkMatrix } from '@/lib/booking/campaign-link-matrix'

type Props = {
  businessSlug: string
  scheduleOrigin: string
  matrix: CampaignLinkMatrix
}

export function ProfessionalCampaignLinkPanel({
  businessSlug,
  scheduleOrigin,
  matrix,
}: Props) {
  const { selectedProfId, mounted } = useProfessionalFilter()

  const effectiveProfId =
    (selectedProfId && matrix.professionals.some((p) => p.id === selectedProfId)
      ? selectedProfId
      : matrix.professionals[0]?.id) ?? null
  const prof = effectiveProfId
    ? matrix.professionals.find((p) => p.id === effectiveProfId)
    : null

  if (matrix.professionals.length === 0) {
    return (
      <div className="rounded-3xl border border-outline-variant/50 bg-surface-container-lowest overflow-hidden shadow-[0_8px_20px_rgba(0,80,97,0.07)]">
        <div className="px-6 py-4 border-b border-outline-variant/30 bg-surface-container-low/50 flex items-center gap-3">
          <span className="flex items-center justify-center w-7 h-7 rounded-lg bg-primary/10 text-primary shrink-0">
            <Link2 className="w-3.5 h-3.5" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-on-surface">Link de campanha</h2>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Agendamento online indisponível até configurar horários e serviços
            </p>
          </div>
        </div>
        <div className="p-4 sm:p-6">
          <p className="text-sm text-on-surface-variant">
            Nenhum profissional com agenda e serviços vinculados. Configure em{' '}
            <strong>Meus Horários</strong> e <strong>Meus Serviços</strong> antes de gerar links.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-3xl border border-outline-variant/50 bg-surface-container-lowest overflow-hidden shadow-[0_8px_20px_rgba(0,80,97,0.07)]">
      <div className="px-6 py-4 border-b border-outline-variant/30 bg-surface-container-low/50 flex items-center gap-3">
        <span className="flex items-center justify-center w-7 h-7 rounded-lg bg-primary/10 text-primary shrink-0">
          <Link2 className="w-3.5 h-3.5" />
        </span>
        <div>
          <h2 className="text-sm font-bold text-on-surface">Link de campanha</h2>
          <p className="text-xs text-on-surface-variant mt-0.5">
            {prof
              ? `Agendamento online com ${prof.name} já selecionado`
              : 'Link direto para o agendamento público'}
          </p>
        </div>
      </div>
      <div className="p-4 sm:p-6">
        {!mounted ? (
          <div className="flex h-24 items-center justify-center">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : !prof || !effectiveProfId ? (
          <p className="text-sm text-on-surface-variant">
            Selecione um profissional no menu lateral para gerar o link.
          </p>
        ) : (
          <CampaignLinkGenerator
            slug={businessSlug}
            scheduleOrigin={scheduleOrigin}
            matrix={matrix}
            fixedProfessionalId={effectiveProfId}
            fixedProfessionalName={prof.name}
            embedded
          />
        )}
      </div>
    </div>
  )
}
