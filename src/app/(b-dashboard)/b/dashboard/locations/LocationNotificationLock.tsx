'use client'

import { useState } from 'react'
import { Lock } from 'lucide-react'
import type { FormFields } from './location-form-fields'

type Props = {
  enabled: boolean
  setForm: (updater: (prev: FormFields) => FormFields) => void
  disabled?: boolean
}

export function LocationNotificationLock({ enabled, setForm, disabled }: Props) {
  const locked = !enabled
  const [confirmOpen, setConfirmOpen] = useState(false)

  const requestLock = (nextLocked: boolean) => {
    if (nextLocked) {
      setConfirmOpen(true)
      return
    }
    setForm((prev) => ({ ...prev, bookingNotificationsEnabled: true }))
  }

  return (
    <div className="mt-6 rounded-xl border border-outline-variant/30 bg-surface-container-low/40 p-4">
      <p className="text-sm font-semibold text-on-surface">WhatsApp desta unidade</p>
      <p className="mt-1 text-[11px] leading-relaxed text-on-surface-variant">
        A trava geral bloqueia o WhatsApp automático dos agendamentos desta unidade, para o paciente e para o
        profissional. O lembrete manual pelo painel continua permitido.
      </p>

      {locked ? (
        <div
          role="status"
          className="mt-3 rounded-xl border border-error/35 bg-error/10 px-3 py-2.5 text-xs leading-relaxed text-on-surface"
        >
          <p className="font-semibold text-error">Trava geral ativa</p>
          <p className="mt-1 text-on-surface-variant">
            Confirmação, cancelamento, reagendamento, lembretes automáticos, aviso da agenda e retorno não saem
            para horários desta unidade.
          </p>
        </div>
      ) : null}

      <label className="mt-4 inline-flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={locked}
          disabled={disabled}
          onChange={(e) => requestLock(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-outline-variant/50 text-error focus:ring-error/40"
        />
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 text-sm font-medium text-on-surface">
            <Lock className="h-3.5 w-3.5 shrink-0 text-error" aria-hidden />
            Trava geral — bloqueia WhatsApp automático
          </span>
        </span>
      </label>

      {confirmOpen ? (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="location-whatsapp-lock-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-outline-variant/35 bg-surface-container-lowest p-5 shadow-lg">
            <h3 id="location-whatsapp-lock-title" className="text-base font-bold text-on-surface">
              Bloquear o WhatsApp desta unidade?
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">
              Paciente e profissional deixam de receber mensagens automáticas nos agendamentos desta unidade.
              Salve a unidade para a trava valer.
            </p>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="cursor-pointer rounded-xl border border-outline-variant/40 px-4 py-2.5 text-sm font-semibold text-on-surface"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setForm((prev) => ({ ...prev, bookingNotificationsEnabled: false }))
                  setConfirmOpen(false)
                }}
                className="cursor-pointer rounded-xl bg-error px-4 py-2.5 text-sm font-semibold text-on-error"
              >
                Sim, bloquear automático
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
