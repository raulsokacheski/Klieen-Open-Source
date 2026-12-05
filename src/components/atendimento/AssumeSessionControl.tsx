'use client'

import { Loader2, Play } from 'lucide-react'

export function AssumeSessionControl({
  patientName,
  serviceName,
  isPreReady,
  isSoftLockTakeover = false,
  isPending,
  error,
  onConfirm,
  onCancel,
}: {
  patientName: string
  serviceName?: string | null
  isPreReady: boolean
  /** Sessão ativa em outro dispositivo/operador — Assumir troca o controller. */
  isSoftLockTakeover?: boolean
  isPending: boolean
  error?: string | null
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <div
      className="fixed inset-0 z-[200] flex items-end justify-center bg-inverse-surface/50 p-4 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="assume-session-title"
    >
      <button
        type="button"
        className="absolute inset-0 cursor-default"
        aria-label="Fechar"
        onClick={() => {
          if (!isPending) onCancel()
        }}
      />
      <div className="relative z-10 m-0 w-full max-w-md rounded-t-3xl border border-outline-variant/40 bg-surface-container-lowest p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-ambient sm:rounded-3xl sm:pb-6">
        <h2 id="assume-session-title" className="text-base font-bold text-on-surface">
          Assumir controle?
        </h2>
        <p className="mt-3 text-lg font-semibold leading-snug text-on-surface">{patientName}</p>
        {serviceName ? (
          <p className="mt-1 text-sm text-on-surface-variant">{serviceName}</p>
        ) : null}
        <p className="mt-3 text-sm text-on-surface-variant">
          {isSoftLockTakeover
            ? 'Outro operador está com o controle deste atendimento. Ao assumir, você passa a editar neste dispositivo.'
            : isPreReady
              ? 'O pré-atendimento está pronto. Ao assumir, você continua a consulta neste dispositivo.'
              : 'Este atendimento está pausado. Ao assumir, a sessão volta a ficar ativa neste dispositivo.'}
        </p>
        {error ? (
          <p className="mt-3 rounded-xl border border-error/30 bg-error-container/30 px-3 py-2 text-sm text-error">
            {error}
          </p>
        ) : null}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          <button
            type="button"
            onClick={onConfirm}
            disabled={isPending}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-on-primary disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Play className="h-4 w-4 fill-on-primary" aria-hidden />
            )}
            {isPending ? 'Assumindo…' : 'Assumir controle'}
          </button>
          <button
            type="button"
            onClick={onCancel}
            disabled={isPending}
            className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-outline-variant px-4 py-3 text-sm font-semibold text-on-surface disabled:cursor-not-allowed disabled:opacity-60"
          >
            Voltar
          </button>
        </div>
      </div>
    </div>
  )
}
