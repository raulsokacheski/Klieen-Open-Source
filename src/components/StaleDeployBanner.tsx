'use client'

import { useCallback, useEffect, useState } from 'react'
import { RefreshCw, X } from 'lucide-react'

import {
  STALE_DEPLOY_EVENT,
  scheduleStaleSoftReload,
  type StaleDeployReason,
} from '@/lib/client/stale-server-action'

type Props = {
  initialBuildDate: string
}

const VERSION_POLL_MS = 3 * 60 * 1000

export function StaleDeployBanner({ initialBuildDate }: Props) {
  const [visible, setVisible] = useState(false)
  const [reason, setReason] = useState<StaleDeployReason>('new_version')
  const [dismissed, setDismissed] = useState(false)
  const [reloading, setReloading] = useState(false)

  const show = useCallback((nextReason: StaleDeployReason) => {
    setReason(nextReason)
    setVisible(true)
    setDismissed(false)
    setReloading(true)
    const delay =
      nextReason === 'new_version' ? 2000 : nextReason === 'deploy_mismatch' ? 1200 : 1500
    scheduleStaleSoftReload(delay)
  }, [])

  useEffect(() => {
    const onStale = (event: Event) => {
      const detail = (event as CustomEvent<{ reason?: StaleDeployReason }>).detail
      show(detail?.reason ?? 'server_action')
    }
    window.addEventListener(STALE_DEPLOY_EVENT, onStale)
    return () => window.removeEventListener(STALE_DEPLOY_EVENT, onStale)
  }, [show])

  useEffect(() => {
    let cancelled = false
    let knownBuildDate = initialBuildDate

    async function checkVersion() {
      try {
        const res = await fetch('/api/app-version', { cache: 'no-store' })
        if (!res.ok || cancelled) return
        const data = (await res.json()) as { versionBuildDate?: string }
        const remote = data.versionBuildDate?.trim()
        if (!remote || remote === knownBuildDate) return
        knownBuildDate = remote
        show('new_version')
      } catch {
        // rede instável — ignorar
      }
    }

    const onVisible = () => {
      if (document.visibilityState === 'visible') void checkVersion()
    }

    const intervalId = window.setInterval(() => void checkVersion(), VERSION_POLL_MS)
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      cancelled = true
      window.clearInterval(intervalId)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [initialBuildDate, show])

  if (!visible || dismissed) return null

  const isActionFailure = reason === 'server_action' || reason === 'deploy_mismatch'

  return (
    <div
      role="status"
      className={`fixed inset-x-0 top-0 z-[100] border-b px-4 py-3 shadow-md ${
        isActionFailure
          ? 'border-amber-300/60 bg-amber-50 text-amber-950 dark:border-amber-700/50 dark:bg-amber-950/90 dark:text-amber-50'
          : 'border-primary/20 bg-primary/10 text-on-surface'
      }`}
    >
      <div className="mx-auto flex max-w-5xl items-start gap-3 sm:items-center">
        <p className="min-w-0 flex-1 text-sm leading-snug">
          {reloading ? (
            <>
              <span className="font-semibold">Atualizando…</span>{' '}
              Recarregando a página para aplicar a versão mais recente.
            </>
          ) : isActionFailure ? (
            <>
              <span className="font-semibold">Atualização do sistema disponível.</span>{' '}
              Recarregue a página para continuar — a aba ficou aberta durante um deploy.
            </>
          ) : (
            <>
              <span className="font-semibold">Nova versão do KLIEEN.</span>{' '}
              Recarregue para usar a versão mais recente.
            </>
          )}
        </p>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-on-primary transition-opacity hover:opacity-90"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${reloading ? 'animate-spin' : ''}`} />
            {reloading ? 'Atualizando' : 'Recarregar'}
          </button>
          {!isActionFailure && !reloading ? (
            <button
              type="button"
              onClick={() => setDismissed(true)}
              className="cursor-pointer rounded-lg p-1.5 text-on-surface-variant transition-colors hover:bg-surface-container-high"
              aria-label="Fechar aviso"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </div>
    </div>
  )
}
