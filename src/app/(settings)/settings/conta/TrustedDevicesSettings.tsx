'use client'

import { useActionState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, MonitorSmartphone, Trash2 } from 'lucide-react'
import {
  revokeAllTrustedDevicesAction,
  revokeTrustedDeviceAction,
  type MfaActionState,
} from '@/lib/actions/mfa'
import { accountSecondaryBtnClass } from './AccountSettingsModal'

type TrustedDevice = {
  id: string
  deviceLabel: string
  createdAt: string
  expiresAt: string
}

type Props = {
  devices: TrustedDevice[]
}

function formatDeviceDate(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso))
}

export function TrustedDevicesSettings({ devices }: Props) {
  const router = useRouter()
  const [revokeState, revokeAction, revokePending] = useActionState<MfaActionState, FormData>(
    revokeTrustedDeviceAction,
    undefined,
  )
  const [revokeAllState, revokeAllAction, revokeAllPending] = useActionState<
    MfaActionState,
    FormData
  >(revokeAllTrustedDevicesAction, undefined)

  const busy = revokePending || revokeAllPending

  useEffect(() => {
    if (revokeState && 'success' in revokeState) router.refresh()
  }, [revokeState, router])

  useEffect(() => {
    if (revokeAllState && 'success' in revokeAllState) router.refresh()
  }, [revokeAllState, router])

  const actionError =
    (revokeState && 'error' in revokeState ? revokeState.error : null) ??
    (revokeAllState && 'error' in revokeAllState ? revokeAllState.error : null)

  if (devices.length === 0) {
    return (
      <p className="text-xs leading-relaxed text-on-surface-variant">
        Nenhum dispositivo confiado. Ao entrar com o app autenticador, marque &quot;Confiar neste
        dispositivo&quot; para pular a verificação por 30 dias neste navegador.
      </p>
    )
  }

  return (
    <div className="space-y-3">
      <p className="text-xs leading-relaxed text-on-surface-variant">
        Estes navegadores podem entrar sem pedir o código do autenticador por até 30 dias.
      </p>

      {actionError && (
        <p className="rounded-lg bg-error-container/20 px-3 py-2 text-xs text-error">{actionError}</p>
      )}

      <ul className="divide-y divide-outline-variant/30 overflow-hidden rounded-xl border border-outline-variant/35">
        {devices.map((device) => (
          <li
            key={device.id}
            className="flex items-start gap-3 bg-surface-container-high/20 px-3.5 py-3 sm:items-center"
          >
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-fixed/15 text-primary sm:mt-0">
              <MonitorSmartphone className="h-4 w-4" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-on-surface">{device.deviceLabel}</p>
              <p className="text-xs text-on-surface-variant">
                Confiado em {formatDeviceDate(device.createdAt)} · expira em{' '}
                {formatDeviceDate(device.expiresAt)}
              </p>
            </div>
            <form action={revokeAction}>
              <input type="hidden" name="grant_id" value={device.id} />
              <button
                type="submit"
                disabled={busy}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-error transition-colors hover:bg-error-container/20 disabled:opacity-60"
              >
                {revokePending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                )}
                Revogar
              </button>
            </form>
          </li>
        ))}
      </ul>

      {devices.length > 1 && (
        <form action={revokeAllAction}>
          <button
            type="submit"
            disabled={busy}
            className={`${accountSecondaryBtnClass} cursor-pointer disabled:opacity-60`}
          >
            {revokeAllPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            Revogar todos os dispositivos
          </button>
        </form>
      )}
    </div>
  )
}
