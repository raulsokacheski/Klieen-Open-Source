'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import type { BookingRequest } from '@/lib/actions/booking-request'
import { setProfessionalAutoAccept } from '@/lib/actions/professionals'
import { resolveAutoAcceptRequests } from '@/lib/booking/auto-accept-default'
import { useProfessionalFilter } from '@/app/(dashboard)/ProfessionalFilterContext'
import { ListViewModeToggle } from '@/components/dashboard/ListViewModeToggle'
import { usePersistedViewMode } from '@/hooks/usePersistedViewMode'
import {
  AlertCircle,
  ChevronRight,
  Inbox,
  User,
  Zap,
  ZapOff,
} from 'lucide-react'
import { RequestBookingCard, RequestBookingListRow } from './RequestBookingItem'

const REQUESTS_VIEW_STORAGE_KEY = 'klieen:p-dashboard:requests-view'

function AutoAcceptToggle({
  enabled,
  isPending,
  onToggle,
}: {
  enabled: boolean
  isPending: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={isPending}
      className={[
        'flex items-center gap-2 text-xs font-semibold px-4 py-2 rounded-xl border transition-all cursor-pointer',
        enabled
          ? 'bg-primary-fixed/20 text-primary border-primary/30 hover:bg-primary-fixed/30'
          : 'bg-surface-container-high text-on-surface-variant border-outline-variant hover:bg-surface-container-highest hover:text-on-surface',
        isPending ? 'opacity-60 cursor-not-allowed' : '',
      ].join(' ')}
    >
      {enabled ? <Zap className="w-3.5 h-3.5" /> : <ZapOff className="w-3.5 h-3.5" />}
      Aceite automático: {enabled ? 'Ativo' : 'Inativo'}
    </button>
  )
}

function RequestsEmptyState({ professionalName }: { professionalName?: string | null }) {
  return (
    <div className="bg-surface-container-lowest rounded-3xl shadow-ambient flex flex-col items-center justify-center py-16 gap-3 border border-outline-variant/30">
      <div className="w-14 h-14 rounded-2xl bg-primary-fixed/20 flex items-center justify-center">
        <AlertCircle className="w-7 h-7 text-primary" />
      </div>
      <p className="text-base font-bold text-on-surface tracking-tight">Tudo em dia!</p>
      <p className="text-sm text-on-surface-variant text-center px-4 max-w-sm">
        {professionalName
          ? `Nenhuma solicitação pendente para ${professionalName}.`
          : 'Nenhuma solicitação pendente no momento.'}
      </p>
    </div>
  )
}

function AutoAcceptOverlay({
  selectedProfName,
  isPending,
  onDisable,
}: {
  selectedProfName: string | null
  isPending: boolean
  onDisable: () => void
}) {
  return (
    <div className="absolute inset-0 z-20 rounded-3xl border border-primary/25 bg-surface/75 backdrop-blur-sm flex items-center justify-center p-5">
      <div className="w-full max-w-xl rounded-3xl border border-primary/30 bg-gradient-to-r from-primary-fixed/35 via-primary-fixed/20 to-surface-container-lowest p-6 shadow-ambient">
        <div className="flex flex-col items-center text-center gap-3">
          <span className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-primary/20 text-primary shrink-0">
            <Zap className="w-5 h-5" />
          </span>
          <div>
            <p className="text-base font-extrabold text-on-surface">Aceite automático ativo</p>
            <p className="text-sm text-on-surface-variant mt-1">
              {selectedProfName ? (
                <>
                  Para <span className="font-semibold text-primary">{selectedProfName}</span>, novas
                  solicitações passam direto para{' '}
                  <span className="font-semibold text-primary">Agendado</span>.
                </>
              ) : (
                <>
                  Novas solicitações são marcadas automaticamente como{' '}
                  <span className="font-semibold text-primary">Agendado</span>.
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onDisable}
            disabled={isPending}
            className={[
              'inline-flex items-center justify-center gap-1.5 text-xs font-bold rounded-xl px-4 py-2.5 border border-error/30 bg-error-container/40 text-error hover:bg-error-container/60 transition-colors cursor-pointer',
              isPending ? 'opacity-60 cursor-not-allowed' : '',
            ].join(' ')}
          >
            <ZapOff className="w-3.5 h-3.5" />
            Desativar agora
          </button>
        </div>
      </div>
    </div>
  )
}

export function RequestsPanel({
  requests,
  initialAutoAcceptByProfessionalId,
}: {
  requests: BookingRequest[]
  initialAutoAcceptByProfessionalId: Record<string, boolean>
}) {
  const [autoAcceptByProfId, setAutoAcceptByProfId] = useState(initialAutoAcceptByProfessionalId)
  const [autoAcceptError, setAutoAcceptError] = useState<string | null>(null)
  const [isAutoAcceptPending, startAutoAcceptTransition] = useTransition()
  const { selectedProfId, professionals, mounted } = useProfessionalFilter()
  const { mode: viewMode, setMode: setViewMode, hydrated } = usePersistedViewMode(
    REQUESTS_VIEW_STORAGE_KEY,
    'list',
  )

  useEffect(() => {
    setAutoAcceptByProfId(initialAutoAcceptByProfessionalId)
  }, [initialAutoAcceptByProfessionalId])

  const selectedProf = useMemo(
    () => professionals.find((p) => p.id === selectedProfId) ?? null,
    [professionals, selectedProfId],
  )

  const autoAcceptEnabled = selectedProfId
    ? resolveAutoAcceptRequests(autoAcceptByProfId[selectedProfId])
    : false

  const filteredRequests = useMemo(() => {
    if (selectedProfId) {
      return requests.filter((r) => r.professional_id === selectedProfId)
    }
    if (professionals.length > 1) {
      return requests
    }
    return []
  }, [requests, selectedProfId, professionals.length])

  const pendingCount = filteredRequests.filter((r) => r.status === 'pending').length

  const toggleAutoAccept = () => {
    if (!selectedProfId) return
    const next = !autoAcceptEnabled
    setAutoAcceptError(null)
    setAutoAcceptByProfId((prev) => ({ ...prev, [selectedProfId]: next }))
    startAutoAcceptTransition(async () => {
      const res = await setProfessionalAutoAccept(selectedProfId, next)
      if (res.error) {
        setAutoAcceptByProfId((prev) => ({ ...prev, [selectedProfId]: !next }))
        setAutoAcceptError(res.error)
      }
    })
  }

  const disableAutoAccept = () => {
    if (isAutoAcceptPending || !autoAcceptEnabled || !selectedProfId) return
    setAutoAcceptError(null)
    setAutoAcceptByProfId((prev) => ({ ...prev, [selectedProfId]: false }))
    startAutoAcceptTransition(async () => {
      const res = await setProfessionalAutoAccept(selectedProfId, false)
      if (res.error) {
        setAutoAcceptByProfId((prev) => ({ ...prev, [selectedProfId]: true }))
        setAutoAcceptError(res.error)
      }
    })
  }

  const countLabel =
    filteredRequests.length === 1
      ? '1 solicitação aberta'
      : `${filteredRequests.length} solicitações abertas`

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-primary">
            <Inbox className="h-5 w-5 shrink-0" />
            <h1 className="text-xl font-bold tracking-tight text-on-surface sm:text-2xl">
              Solicitações
            </h1>
          </div>
          <p className="mt-1 text-sm text-on-surface-variant">
            Fila de agendamentos enviados pelos clientes — aceite, reagende ou recuse.
          </p>
        </div>
        <AutoAcceptToggle
          enabled={autoAcceptEnabled}
          isPending={isAutoAcceptPending || !selectedProfId}
          onToggle={toggleAutoAccept}
        />
      </header>

      {autoAcceptError ? (
        <p className="rounded-xl border border-error/35 bg-error/10 px-4 py-2.5 text-sm text-error">
          {autoAcceptError}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-surface-container-lowest shadow-ambient border border-outline-variant/30">
          <span className="w-2 h-2 rounded-full bg-error" />
          <span className="text-xs font-bold text-on-surface tabular-nums">{pendingCount}</span>
          <span className="text-xs text-on-surface-variant">
            pendente{pendingCount !== 1 ? 's' : ''}
          </span>
        </div>
        {mounted && selectedProf && (
          <div className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-primary-fixed/20 border border-primary/20">
            <User className="w-3.5 h-3.5 text-primary shrink-0" />
            <span className="text-xs font-bold text-primary truncate max-w-[160px]">
              {selectedProf.name}
            </span>
          </div>
        )}
      </div>

      <div className="relative min-h-[280px]">
        <div
          className={[
            'transition-all',
            autoAcceptEnabled ? 'pointer-events-none select-none blur-[1.5px] opacity-35' : '',
          ].join(' ')}
        >
          {filteredRequests.length === 0 ? (
            <RequestsEmptyState professionalName={mounted ? selectedProf?.name : null} />
          ) : (
            <>
              <div className="mb-3 flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-on-surface">{countLabel}</p>
                <ListViewModeToggle
                  mode={viewMode}
                  onChange={setViewMode}
                  hydrated={hydrated}
                />
              </div>
              {viewMode === 'list' ? (
                <ul className="flex flex-col gap-2" aria-label="Solicitações em lista">
                  {filteredRequests.map((request) => (
                    <RequestBookingListRow key={request.id} request={request} />
                  ))}
                </ul>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {filteredRequests.map((request) => (
                    <RequestBookingCard key={request.id} request={request} />
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {autoAcceptEnabled && (
          <AutoAcceptOverlay
            selectedProfName={selectedProf?.name ?? null}
            isPending={isAutoAcceptPending}
            onDisable={disableAutoAccept}
          />
        )}
      </div>

      <div className="flex justify-end">
        <Link
          href="/p/dashboard/patients"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline transition-colors cursor-pointer"
        >
          Ver todos os pacientes
          <ChevronRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  )
}
