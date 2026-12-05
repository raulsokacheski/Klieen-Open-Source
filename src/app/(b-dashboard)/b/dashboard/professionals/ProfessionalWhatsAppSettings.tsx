'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Lock } from 'lucide-react'

type Props = {
  professionalId: string
  initialNotificationsEnabled: boolean
  fieldHintClass: string
}

export function ProfessionalWhatsAppSettings({
  professionalId,
  initialNotificationsEnabled,
  fieldHintClass,
}: Props) {
  const [generalLock, setGeneralLock] = useState(!initialNotificationsEnabled)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [pendingLock, setPendingLock] = useState(false)

  const requestGeneralLock = (next: boolean) => {
    if (next) {
      setPendingLock(true)
      setConfirmOpen(true)
      return
    }
    setGeneralLock(false)
  }

  const confirmGeneralLock = () => {
    setGeneralLock(true)
    setConfirmOpen(false)
    setPendingLock(false)
  }

  const cancelGeneralLock = () => {
    setConfirmOpen(false)
    setPendingLock(false)
  }

  return (
    <div className="mt-4 rounded-xl border border-outline-variant/30 bg-surface-container-low/40 p-4">
      <p className="text-sm font-semibold text-on-surface">WhatsApp deste profissional</p>
      <p className={`${fieldHintClass} mt-1`}>
        Mensagens transacionais (paciente e profissional separados), lembretes e aviso da agenda são
        configurados em{' '}
        <Link
          href="/b/dashboard/integration/whatsapp/notificacoes"
          className="cursor-pointer font-semibold text-primary hover:underline"
        >
          Integrações → Notificações WhatsApp
        </Link>
        . A trava geral abaixo bloqueia <strong className="font-semibold text-on-surface">tudo</strong> automático
        deste profissional de uma vez.
      </p>

      {(generalLock || pendingLock) ? (
        <div
          role="status"
          className="mt-3 rounded-xl border border-error/35 bg-error/10 px-3 py-2.5 text-xs leading-relaxed text-on-surface"
        >
          <p className="font-semibold text-error">Trava geral ativa</p>
          <p className="mt-1 text-on-surface-variant">
            Com esta opção ligada, <strong className="font-semibold text-on-surface">nem o paciente nem o profissional</strong>{' '}
            recebem WhatsApp automático nos agendamentos deste profissional (confirmação, cancelamento,
            reagendamento, lembretes automáticos e aviso da agenda).
          </p>
        </div>
      ) : null}

      {!generalLock ? (
        <input type="hidden" name="booking_notifications_enabled" value="1" />
      ) : null}

      <div className="mt-4">
        <label
          htmlFor={`whatsapp-lock-${professionalId}`}
          className="inline-flex cursor-pointer items-start gap-3"
        >
          <input
            id={`whatsapp-lock-${professionalId}`}
            type="checkbox"
            checked={generalLock || pendingLock}
            onChange={(e) => requestGeneralLock(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-outline-variant/50 text-error focus:ring-error/40"
          />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 text-sm font-medium text-on-surface">
              <Lock className="h-3.5 w-3.5 shrink-0 text-error" aria-hidden />
              Trava geral — bloqueia WhatsApp automático
            </span>
            <span className={`${fieldHintClass} mt-0.5 block`}>
              Se ligada, <strong className="font-semibold text-on-surface">paciente e profissional deixam de receber</strong>{' '}
              mensagens automáticas nos agendamentos deste profissional. Lembrete manual pelo painel continua
              permitido (só para o paciente).
            </span>
          </span>
        </label>
      </div>

      {confirmOpen ? (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`whatsapp-lock-title-${professionalId}`}
        >
          <div className="w-full max-w-md rounded-2xl border border-outline-variant/35 bg-surface-container-lowest p-5 shadow-lg">
            <h3
              id={`whatsapp-lock-title-${professionalId}`}
              className="text-base font-bold text-on-surface"
            >
              Ativar trava geral?
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">
              <strong className="font-semibold text-on-surface">Nem o paciente nem o profissional</strong>{' '}
              receberão WhatsApp automático nos agendamentos deste profissional — confirmações, cancelamentos,
              reagendamentos, lembretes automáticos e aviso da agenda de amanhã.
            </p>
            <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">
              A equipe ainda poderá enviar{' '}
              <strong className="font-semibold text-on-surface">lembrete manual</strong> ao paciente pelo painel.
            </p>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={cancelGeneralLock}
                className="cursor-pointer rounded-xl border border-outline-variant/40 px-4 py-2.5 text-sm font-semibold text-on-surface"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmGeneralLock}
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
