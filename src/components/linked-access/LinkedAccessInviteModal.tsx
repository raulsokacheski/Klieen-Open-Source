'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { BellRing, X } from 'lucide-react'
import type { ProfessionalInviteData, BusinessConnectionRequest } from '@/lib/actions/professionals'
import { useBProfessionalPanelGateOptional } from '@/components/dashboard/b-setup-wizard/BProfessionalPanelGateContext'
import {
  BusinessConnectionCard,
  ProfessionalInviteCard,
} from '@/components/linked-access/LinkedAccessInviteCards'
import { completeLinkedAccessResponse } from '@/components/linked-access/completeLinkedAccessResponse'

const SNOOZE_STORAGE_KEY = 'klieen-linked-access-invite-snoozed'

type PendingItem =
  | { kind: 'connection'; id: string; data: BusinessConnectionRequest }
  | { kind: 'invite'; id: string; data: ProfessionalInviteData }

function readSnoozedIds(): Set<string> {
  if (typeof window === 'undefined') return new Set()
  try {
    const raw = sessionStorage.getItem(SNOOZE_STORAGE_KEY)
    if (!raw) return new Set()
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return new Set()
    return new Set(parsed.filter((id): id is string => typeof id === 'string'))
  } catch {
    return new Set()
  }
}

function snoozeId(id: string) {
  const snoozed = readSnoozedIds()
  snoozed.add(id)
  sessionStorage.setItem(SNOOZE_STORAGE_KEY, JSON.stringify([...snoozed]))
}

export function LinkedAccessInviteModal({
  invites: initialInvites = [],
  connectionRequests: initialConnectionRequests = [],
}: {
  invites?: ProfessionalInviteData[]
  connectionRequests?: BusinessConnectionRequest[]
}) {
  const router = useRouter()
  const panelGate = useBProfessionalPanelGateOptional()
  const [portalReady, setPortalReady] = useState(false)
  const [open, setOpen] = useState(false)
  const [invites, setInvites] = useState(initialInvites)
  const [connectionRequests, setConnectionRequests] = useState(initialConnectionRequests)
  const [snoozedIds, setSnoozedIds] = useState<Set<string>>(() => new Set())

  useEffect(() => {
    setPortalReady(true)
  }, [])

  useEffect(() => {
    setInvites(initialInvites)
  }, [initialInvites])

  useEffect(() => {
    setConnectionRequests(initialConnectionRequests)
  }, [initialConnectionRequests])

  const pendingItems = useMemo<PendingItem[]>(() => {
    const connections = connectionRequests.map(
      (request): PendingItem => ({ kind: 'connection', id: request.id, data: request }),
    )
    const professionalInvites = invites.map(
      (invite): PendingItem => ({ kind: 'invite', id: invite.id, data: invite }),
    )
    return [...connections, ...professionalInvites]
  }, [connectionRequests, invites])

  const visibleItems = useMemo(
    () => pendingItems.filter(item => !snoozedIds.has(item.id)),
    [pendingItems, snoozedIds],
  )

  const currentItem = visibleItems[0] ?? null
  const totalPending = pendingItems.length

  useEffect(() => {
    setSnoozedIds(readSnoozedIds())
  }, [])

  useEffect(() => {
    if (visibleItems.length > 0) {
      setOpen(true)
    } else {
      setOpen(false)
    }
  }, [visibleItems.length, currentItem?.id])

  const handleInviteDone = useCallback((id: string, accepted: boolean) => {
    setInvites(prev => prev.filter(invite => invite.id !== id))
    setOpen(false)
    completeLinkedAccessResponse(router, accepted, panelGate)
  }, [panelGate, router])

  const handleConnectionDone = useCallback((id: string, accepted: boolean) => {
    setConnectionRequests(prev => prev.filter(request => request.id !== id))
    setOpen(false)
    completeLinkedAccessResponse(router, accepted, panelGate)
  }, [panelGate, router])

  const handleSnooze = useCallback(() => {
    if (!currentItem) return
    snoozeId(currentItem.id)
    setSnoozedIds(readSnoozedIds())
    setOpen(false)
  }, [currentItem])

  if (!portalReady || !open || !currentItem || totalPending === 0) {
    return null
  }

  const queueLabel =
    visibleItems.length > 1
      ? `${visibleItems.length} pendentes`
      : totalPending > 1
        ? `${totalPending} no total`
        : null

  return createPortal(
    <div
      className="fixed inset-0 z-[300] flex items-end sm:items-center justify-center sm:p-4 bg-inverse-surface/55 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="linked-access-invite-title"
    >
      <div className="bg-surface-container-lowest dark:bg-surface-container-lowest rounded-t-3xl sm:rounded-3xl shadow-2xl w-full sm:max-w-md flex flex-col max-h-[90dvh] overflow-hidden border border-outline-variant/30">
        <div className="shrink-0 flex items-start justify-between gap-3 px-5 pt-5 pb-4 border-b border-outline-variant/20">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className="relative flex shrink-0">
                <span className="absolute inline-flex h-full w-full rounded-full bg-primary opacity-60 animate-ping" />
                <BellRing className="relative w-4 h-4 text-primary" />
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                Convite pendente
              </span>
            </div>
            <h2 id="linked-access-invite-title" className="text-lg font-bold text-on-surface leading-tight">
              Você recebeu um convite
            </h2>
            <p className="text-sm text-on-surface-variant mt-1 leading-relaxed">
              {currentItem.kind === 'invite'
                ? 'Aceite para acessar o painel profissional com este perfil.'
                : 'Aceite para conectar sua conta ao negócio.'}
            </p>
            {queueLabel && (
              <p className="text-xs font-medium text-on-surface-variant mt-2">
                {queueLabel}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={handleSnooze}
            title="Fechar por agora"
            className="w-8 h-8 flex items-center justify-center rounded-xl text-outline hover:bg-surface-container-high hover:text-on-surface transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4">
          {currentItem.kind === 'invite' ? (
            <ProfessionalInviteCard
              invite={currentItem.data}
              onDone={handleInviteDone}
              compact
            />
          ) : (
            <BusinessConnectionCard
              request={currentItem.data}
              onDone={handleConnectionDone}
              compact
            />
          )}
        </div>

        <div className="shrink-0 px-5 pb-5 pt-2 border-t border-outline-variant/20">
          <button
            type="button"
            onClick={handleSnooze}
            className="w-full py-2.5 rounded-xl text-sm font-medium text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer"
          >
            Responder depois
          </button>
          <p className="text-[11px] text-center text-on-surface-variant/80 mt-2">
            O convite continua disponível no sino de notificações.
          </p>
        </div>
      </div>
    </div>,
    document.body,
  )
}
