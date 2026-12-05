'use client'

import type { ReactNode } from 'react'
import type { BookingNativeNotificationLogView } from '@/lib/actions/admin'
import {
  AUDIENCE_PT,
  EVENT_PT,
  STATUS_PT,
  formatLogDateTime,
  formatPhone,
  formatRecipientSent,
  getLogFromLabel,
  getOriginChannelLabel,
  sentDiffersFromCadastro,
} from '@/app/(admin)/admin/integracao/whatsapp/logs/bookingNativeLogLabels'
import { LogDeParaBlock } from '@/app/(admin)/admin/integracao/whatsapp/logs/LogDeParaBlock'
import { WhatsAppMessagePreview } from '@/app/(admin)/admin/integracao/whatsapp/logs/WhatsAppMessagePreview'
import { AlertTriangle, CheckCircle2, Clock3, X } from 'lucide-react'

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-xl border border-outline-variant/20 bg-surface-container-low px-3 py-2.5">
      <p className="text-[10px] font-bold uppercase tracking-wide text-outline">{label}</p>
      <div className="mt-1 text-sm text-on-surface">{value}</div>
    </div>
  )
}

function StatusBadge({ status }: { status: string }) {
  const className =
    status === 'success'
      ? 'border-green-200 bg-green-50 text-green-800 dark:border-green-800 dark:bg-green-900/25 dark:text-green-300'
      : status === 'skipped'
        ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-900/25 dark:text-amber-200'
        : 'border-red-200 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-900/25 dark:text-red-200'

  return (
    <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${className}`}>
      {STATUS_PT[status] ?? status}
    </span>
  )
}

export function LogDetailModal({
  log,
  onClose,
}: {
  log: BookingNativeNotificationLogView
  onClose: () => void
}) {
  const usedFallback = sentDiffersFromCadastro(log)
  const destPhone = log.audience === 'patient' ? log.patient_phone : log.professional_phone
  const senderLabel = getLogFromLabel(log).title

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="log-detail-title"
    >
      <div className="relative flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-3xl border border-outline-variant/35 bg-surface-container-lowest shadow-2xl sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3 border-b border-outline-variant/20 px-5 py-4">
          <div className="min-w-0">
            <h2 id="log-detail-title" className="text-base font-bold text-on-surface">
              Detalhes do envio
            </h2>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-on-surface-variant">
              <Clock3 className="h-3.5 w-3.5 shrink-0" />
              {formatLogDateTime(log.created_at)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl p-2 text-on-surface-variant transition hover:bg-surface-container-high"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4">
          <LogDeParaBlock log={log} />

          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={log.status} />
            <span className="rounded-full border border-outline-variant/35 bg-surface-container px-2.5 py-0.5 text-[11px] font-medium text-on-surface-variant">
              {EVENT_PT[log.webhook_event] ?? log.webhook_event}
            </span>
            <span className="rounded-full border border-outline-variant/35 bg-surface-container px-2.5 py-0.5 text-[11px] font-medium text-on-surface-variant">
              {AUDIENCE_PT[log.audience] ?? log.audience}
            </span>
            {usedFallback ? (
              <span className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary">
                Fallback 9º dígito
              </span>
            ) : null}
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <DetailRow label="Clínica" value={log.business_name} />
            <DetailRow
              label="Canal (modo atual)"
              value={getOriginChannelLabel(
                log.current_delivery_origin,
                log.business_name,
                log.messaging_provider_label,
              )}
            />
            <DetailRow label="Número no cadastro" value={formatPhone(destPhone)} />
            <DetailRow
              label="Enviado à Evolution"
              value={
                log.recipient_sent ? (
                  <span>
                    {formatRecipientSent(log.recipient_sent)}
                    <span className="mt-1 block font-mono text-[10px] text-outline">{log.recipient_sent}</span>
                  </span>
                ) : (
                  '—'
                )
              }
            />
            <DetailRow
              label="Pedido"
              value={
                <span className="break-all font-mono text-xs">
                  {log.booking_request_id ?? 'Sem pedido vinculado'}
                </span>
              }
            />
            <DetailRow label="Slug" value={log.business_slug ? `/${log.business_slug}` : '—'} />
          </div>

          {log.message_body ? (
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wide text-outline">Mensagem enviada</p>
              <WhatsAppMessagePreview
                body={log.message_body}
                sentAt={log.created_at}
                senderLabel={senderLabel}
              />
            </div>
          ) : log.status !== 'skipped' ? (
            <p className="text-xs text-on-surface-variant">
              Conteúdo da mensagem não registrado (envio anterior à atualização ou falha antes do texto).
            </p>
          ) : null}

          {log.delivery_note ? (
            <div className="rounded-2xl border border-green-200/70 bg-green-50/80 px-3 py-3 text-sm text-green-900 dark:border-green-800/70 dark:bg-green-900/20 dark:text-green-100">
              <p className="text-xs font-bold uppercase tracking-wide">Detalhe do envio</p>
              <p className="mt-1 whitespace-pre-wrap break-words">{log.delivery_note}</p>
            </div>
          ) : null}

          {log.error_message ? (
            <div className="rounded-2xl border border-amber-200/70 bg-amber-50/80 px-3 py-3 text-sm text-amber-950 dark:border-amber-800/70 dark:bg-amber-900/20 dark:text-amber-100">
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {log.status === 'error' ? 'Erro' : 'Observação'}
              </p>
              <p className="mt-1 whitespace-pre-wrap break-words">{log.error_message}</p>
            </div>
          ) : null}

          {log.status === 'success' && !log.delivery_note && !log.error_message ? (
            <div className="flex items-center gap-2 rounded-2xl border border-green-200/70 bg-green-50/80 px-3 py-3 text-sm text-green-900 dark:border-green-800/70 dark:bg-green-900/20 dark:text-green-100">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Envio concluído no formato do cadastro.
            </div>
          ) : null}
        </div>

        <div className="border-t border-outline-variant/20 px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-xl bg-surface-container-high text-sm font-semibold text-on-surface transition hover:bg-surface-container-highest"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  )
}
