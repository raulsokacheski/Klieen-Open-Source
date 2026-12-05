'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { BellRing } from 'lucide-react'
import type { ProfessionalInviteData, BusinessConnectionRequest } from '@/lib/actions/professionals'
import { useBProfessionalPanelGateOptional } from '@/components/dashboard/b-setup-wizard/BProfessionalPanelGateContext'
import {
  BusinessConnectionCard,
  ProfessionalInviteCard,
} from '@/components/linked-access/LinkedAccessInviteCards'
import { completeLinkedAccessResponse } from '@/components/linked-access/completeLinkedAccessResponse'

type Props = {
  invites: ProfessionalInviteData[]
  connectionRequests: BusinessConnectionRequest[]
}

export function LinkedAccessPendingPanel({
  invites: initialInvites,
  connectionRequests: initialConnectionRequests,
}: Props) {
  const router = useRouter()
  const panelGate = useBProfessionalPanelGateOptional()
  const [invites, setInvites] = useState(initialInvites)
  const [connectionRequests, setConnectionRequests] = useState(initialConnectionRequests)

  useEffect(() => {
    setInvites(initialInvites)
  }, [initialInvites])

  useEffect(() => {
    setConnectionRequests(initialConnectionRequests)
  }, [initialConnectionRequests])

  const total = invites.length + connectionRequests.length

  const handleInviteDone = useCallback((id: string, accepted: boolean) => {
    setInvites(prev => prev.filter(invite => invite.id !== id))
    completeLinkedAccessResponse(router, accepted, panelGate)
  }, [panelGate, router])

  const handleConnectionDone = useCallback((id: string, accepted: boolean) => {
    setConnectionRequests(prev => prev.filter(request => request.id !== id))
    completeLinkedAccessResponse(router, accepted, panelGate)
  }, [panelGate, router])

  if (total === 0) return null

  return (
    <section
      aria-label="Convites pendentes"
      className="relative overflow-hidden rounded-2xl border border-primary/35 bg-primary/5 shadow-ambient dark:border-primary/40 dark:bg-primary/10"
    >
      <div
        className="pointer-events-none absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-primary via-primary/80 to-secondary/70"
        aria-hidden
      />

      <div className="relative p-4 sm:p-5">
        <header className="mb-4 flex items-start gap-3">
          <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary ring-1 ring-primary/20">
            <span className="absolute inline-flex h-full w-full rounded-xl bg-primary/30 opacity-70 animate-ping" />
            <BellRing className="relative h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-primary">
              {total === 1 ? 'Convite pendente' : `${total} convites pendentes`}
            </p>
            <h2 className="mt-0.5 text-base font-bold text-on-surface sm:text-lg">
              Você foi convidado para acessar um painel profissional
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-on-surface-variant">
              Aceite abaixo para vincular sua conta ou recuse se não reconhecer o convite.
            </p>
          </div>
        </header>

        <div className="space-y-3">
          {connectionRequests.map(request => (
            <div
              key={request.id}
              className="rounded-2xl border border-outline-variant/45 bg-surface-container-lowest p-4 dark:border-outline-variant/40"
            >
              <BusinessConnectionCard
                request={request}
                onDone={handleConnectionDone}
                compact
              />
            </div>
          ))}
          {invites.map(invite => (
            <div
              key={invite.id}
              className="rounded-2xl border border-outline-variant/45 bg-surface-container-lowest p-4 dark:border-outline-variant/40"
            >
              <ProfessionalInviteCard
                invite={invite}
                onDone={handleInviteDone}
                compact
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
