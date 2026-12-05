'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowRight, MessageCircle, X } from 'lucide-react'
import { getBusinessNotificationDeliveryStatus } from '@/lib/actions/integrations'
import {
  incrementWhatsAppDisconnectPromptCount,
  readWhatsAppDisconnectPromptCount,
  WHATSAPP_DISCONNECT_PROMPT_INITIAL_DELAY_MS,
  WHATSAPP_DISCONNECT_PROMPT_MAX_SHOWS,
  whatsappDisconnectPromptStorageKey,
} from '@/lib/notifications/whatsapp-disconnect-prompt-storage'

const INTEGRATION_HREF = '/b/dashboard/integration'

function isIntegrationPath(pathname: string | null): boolean {
  if (!pathname) return false
  return pathname === INTEGRATION_HREF || pathname.startsWith(`${INTEGRATION_HREF}/`)
}

type Props = {
  userId: string
  businessId: string
  /** ISO do cookie `klieen_session_started` — nova sessão de login reinicia o contador. */
  sessionStartedAt: string | null
  /** Dono do negócio (pode reconectar o WhatsApp). */
  enabled: boolean
}

function shouldOfferDisconnectPrompt(
  status: Awaited<ReturnType<typeof getBusinessNotificationDeliveryStatus>>,
): boolean {
  if (!('success' in status) || !status.success) return false
  return status.mode === 'own' && !status.whatsAppConnected && status.serviceAvailable
}

export function WhatsAppDisconnectLoginPrompt({
  userId,
  businessId,
  sessionStartedAt,
  enabled,
}: Props) {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const checkingRef = useRef(false)
  const initialTimerRef = useRef<number | null>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  const storageKey =
    enabled && sessionStartedAt
      ? whatsappDisconnectPromptStorageKey(userId, sessionStartedAt, businessId)
      : null

  const clearInitialTimer = useCallback(() => {
    if (initialTimerRef.current != null) {
      window.clearTimeout(initialTimerRef.current)
      initialTimerRef.current = null
    }
  }, [])

  const tryOpenPrompt = useCallback(async () => {
    if (!storageKey || checkingRef.current) return
    if (isIntegrationPath(pathname)) return
    if (readWhatsAppDisconnectPromptCount(storageKey) >= WHATSAPP_DISCONNECT_PROMPT_MAX_SHOWS) return

    checkingRef.current = true
    try {
      const status = await getBusinessNotificationDeliveryStatus()
      if (!shouldOfferDisconnectPrompt(status)) {
        setOpen(false)
        return
      }

      setOpen(true)
      incrementWhatsAppDisconnectPromptCount(storageKey)
    } finally {
      checkingRef.current = false
    }
  }, [pathname, storageKey])

  useEffect(() => {
    if (!enabled || !storageKey) return

    initialTimerRef.current = window.setTimeout(() => {
      initialTimerRef.current = null
      void tryOpenPrompt()
    }, WHATSAPP_DISCONNECT_PROMPT_INITIAL_DELAY_MS)

    return clearInitialTimer
  }, [clearInitialTimer, enabled, storageKey, tryOpenPrompt])

  useEffect(() => {
    if (isIntegrationPath(pathname)) setOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  if (!mounted || !open || isIntegrationPath(pathname)) return null

  return createPortal(
    <div
      role="status"
      aria-live="polite"
      aria-labelledby="whatsapp-disconnect-prompt-title"
      aria-describedby="whatsapp-disconnect-prompt-desc"
      className="fixed bottom-4 left-4 right-4 z-[120] mx-auto w-full max-w-sm sm:left-auto sm:right-6 sm:mx-0"
    >
      <div className="rounded-2xl border border-outline-variant/50 bg-surface-container-lowest p-4 shadow-lg ring-1 ring-black/5 dark:ring-white/5">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-container-high text-on-surface-variant">
            <MessageCircle className="h-4 w-4" aria-hidden />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <h2 id="whatsapp-disconnect-prompt-title" className="text-sm font-semibold text-on-surface">
                WhatsApp desconectado
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="-mr-1 -mt-0.5 flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-outline transition-colors hover:bg-surface-container-high hover:text-on-surface"
                aria-label="Fechar aviso"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <p id="whatsapp-disconnect-prompt-desc" className="mt-1 text-xs leading-relaxed text-on-surface-variant">
              Mensagens automáticas pausadas. Reconecte quando puder — leva cerca de 1 minuto.
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Link
                href={INTEGRATION_HREF}
                onClick={() => setOpen(false)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary transition-opacity hover:brightness-110"
              >
                Reconectar
                <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="cursor-pointer px-1 py-1.5 text-xs font-medium text-on-surface-variant transition-colors hover:text-on-surface"
              >
                Agora não
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
