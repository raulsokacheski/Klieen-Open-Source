'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  adminDeleteAllBookingNativeNotificationLogs,
  adminDeleteBusinessBookingNativeNotificationLogs,
} from '@/lib/actions/admin'
import { AlertTriangle, Loader2, Trash2, X } from 'lucide-react'

type Props = {
  businessId?: string
  businessName?: string
  variant?: 'global' | 'group'
}

export function ClearBookingNativeLogsButton({
  businessId,
  businessName,
  variant = 'group',
}: Props) {
  const router = useRouter()
  const [isOpen, setIsOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const isGlobal = !businessId
  const title = isGlobal ? 'Apagar todos os logs' : 'Apagar logs desta conta'
  const confirmTitle = isGlobal ? 'Apagar todos os logs?' : `Apagar logs de "${businessName ?? 'esta conta'}"?`
  const description = isGlobal
    ? 'Isso removerá todos os registros do log de envio nativo do WhatsApp. Esta ação não pode ser desfeita.'
    : 'Isso removerá apenas os registros desta conta/clínica no log de envio nativo. Esta ação não pode ser desfeita.'

  function handleConfirm() {
    setError(null)
    startTransition(async () => {
      const result = isGlobal
        ? await adminDeleteAllBookingNativeNotificationLogs()
        : await adminDeleteBusinessBookingNativeNotificationLogs(String(businessId))

      if ('error' in result) {
        setError(result.error)
        return
      }

      setIsOpen(false)
      router.refresh()
    })
  }

  const buttonClass =
    variant === 'global'
      ? 'inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-error/30 bg-error/8 px-4 py-2 text-xs font-semibold text-error shadow-sm transition hover:bg-error/12 disabled:cursor-not-allowed disabled:opacity-50'
      : 'inline-flex min-h-[34px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-error/25 bg-error/5 px-3 py-2 text-[11px] font-semibold text-error transition hover:bg-error/10 disabled:cursor-not-allowed disabled:opacity-50'

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null)
          setIsOpen(true)
        }}
        disabled={isPending}
        className={buttonClass}
      >
        <Trash2 className={variant === 'global' ? 'h-4 w-4' : 'h-3.5 w-3.5'} />
        {title}
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-native-logs-title"
        >
          <div className="relative w-full max-w-md rounded-3xl border border-outline-variant/35 bg-surface-container-lowest shadow-2xl">
            <button
              type="button"
              onClick={() => {
                if (isPending) return
                setIsOpen(false)
              }}
              className="absolute right-4 top-4 rounded-xl p-1.5 text-on-surface-variant hover:bg-surface-container-high"
              aria-label="Fechar"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="px-5 py-5 sm:px-6">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-error/10 text-error">
                  <AlertTriangle className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <h2 id="clear-native-logs-title" className="pr-8 text-base font-bold text-on-surface">
                    {confirmTitle}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">
                    {description}
                  </p>
                </div>
              </div>

              {error && (
                <div className="mt-4 rounded-2xl border border-error/20 bg-error/10 px-3 py-3 text-xs text-error">
                  {error}
                </div>
              )}

              <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => {
                    if (isPending) return
                    setIsOpen(false)
                  }}
                  disabled={isPending}
                  className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-outline-variant px-4 py-2 text-sm font-semibold text-on-surface transition hover:bg-surface-container-high disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  disabled={isPending}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-error px-4 py-2 text-sm font-semibold text-on-error transition hover:bg-error/90 disabled:opacity-50"
                >
                  {isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Apagando...
                    </>
                  ) : (
                    'Sim, apagar'
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
