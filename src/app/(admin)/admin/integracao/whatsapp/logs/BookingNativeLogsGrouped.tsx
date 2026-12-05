'use client'

import { useState } from 'react'
import type { BookingNativeNotificationLogView } from '@/lib/actions/admin'
import { ClearBookingNativeLogsButton } from '@/app/(admin)/admin/booking-native-sends/ClearBookingNativeLogsButton'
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
import {
  buildLogGroups,
  buildOperationGroups,
} from '@/app/(admin)/admin/integracao/whatsapp/logs/bookingNativeLogGrouping'
import { LogDeParaBlock } from '@/app/(admin)/admin/integracao/whatsapp/logs/LogDeParaBlock'
import { LogDetailModal } from '@/app/(admin)/admin/integracao/whatsapp/logs/LogDetailModal'
import { WhatsAppMessagePreview } from '@/app/(admin)/admin/integracao/whatsapp/logs/WhatsAppMessagePreview'
import { Clock3, MinusCircle } from 'lucide-react'

type Props = {
  logs: BookingNativeNotificationLogView[]
}

function StatusBadge({ status }: { status: string }) {
  const className =
    status === 'success'
      ? 'border-green-200 bg-green-50 text-green-800 dark:border-green-800 dark:bg-green-900/25 dark:text-green-300'
      : status === 'skipped'
        ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-900/25 dark:text-amber-200'
        : 'border-red-200 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-900/25 dark:text-red-200'

  return (
    <span className={`inline-flex shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${className}`}>
      {STATUS_PT[status] ?? status}
    </span>
  )
}

function deliveryPreview(log: BookingNativeNotificationLogView): string | null {
  return log.delivery_note ?? log.error_message ?? null
}

export function BookingNativeLogsGrouped({ logs }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = logs.find((log) => log.id === selectedId) ?? null
  const groupedLogs = buildLogGroups(logs)

  if (logs.length === 0) {
    return (
      <div className="rounded-2xl border border-outline-variant/30 bg-surface-container-lowest px-4 py-12 text-center text-sm text-outline">
        Nenhum registro ainda. Após envios pelo WhatsApp nativo, os eventos aparecem aqui.
      </div>
    )
  }

  return (
    <>
      <div className="space-y-6">
        {groupedLogs.map((group) => {
          const operations = buildOperationGroups(group.logs)
          const clinicWhatsapp = formatPhone(group.businessWhatsapp)
          const clinicPhone = formatPhone(group.businessPhone)

          return (
            <section
              key={group.businessId}
              className="overflow-hidden rounded-3xl border border-outline-variant/30 bg-surface-container-lowest shadow-sm"
            >
              <div className="border-b border-outline-variant/20 bg-surface-container-low/60 px-4 py-4 sm:px-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold text-on-surface">{group.businessName}</h2>
                      {group.businessSlug ? (
                        <span className="rounded-full border border-outline-variant/35 bg-surface-container px-2.5 py-1 text-[11px] font-semibold text-on-surface-variant">
                          /{group.businessSlug}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-on-surface-variant">
                      {group.businessOwnerEmail ? (
                        <span>
                          <strong className="font-medium text-on-surface">Login da conta:</strong>{' '}
                          {group.businessOwnerEmail}
                        </span>
                      ) : null}
                      {group.businessEmail &&
                      group.businessEmail.toLowerCase() !==
                        (group.businessOwnerEmail ?? '').toLowerCase() ? (
                        <span>
                          <strong className="font-medium text-on-surface">E-mail de contato:</strong>{' '}
                          {group.businessEmail}
                        </span>
                      ) : null}
                      <span>
                        <strong className="font-medium text-on-surface">Último envio:</strong>{' '}
                        {formatLogDateTime(group.lastCreatedAt)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-stretch gap-2 sm:items-end">
                    <div className="flex flex-wrap gap-2">
                      <span className="inline-flex rounded-full border border-outline-variant/35 bg-surface-container px-2.5 py-1 text-[11px] font-semibold text-on-surface-variant">
                        {group.counts.total} linhas
                      </span>
                      <span className="inline-flex rounded-full border border-green-200 bg-green-50 px-2.5 py-1 text-[11px] font-semibold text-green-800 dark:border-green-800 dark:bg-green-900/25 dark:text-green-300">
                        {group.counts.success} sucesso
                      </span>
                      <span className="inline-flex rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-800 dark:border-red-800 dark:bg-red-900/25 dark:text-red-300">
                        {group.counts.error} erro
                      </span>
                    </div>
                    <ClearBookingNativeLogsButton
                      businessId={group.businessId}
                      businessName={group.businessName}
                    />
                  </div>
                </div>

                <div className="mt-4 grid gap-2 sm:grid-cols-3">
                  <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-low px-3 py-2.5">
                    <p className="text-[11px] uppercase tracking-wide text-outline">WhatsApp da clínica</p>
                    <p className="mt-1 font-medium text-on-surface">{clinicWhatsapp}</p>
                  </div>
                  <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-low px-3 py-2.5">
                    <p className="text-[11px] uppercase tracking-wide text-outline">Telefone da clínica</p>
                    <p className="mt-1 font-medium text-on-surface">{clinicPhone}</p>
                  </div>
                  <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-low px-3 py-2.5">
                    <p className="text-[11px] uppercase tracking-wide text-outline">Rota atual</p>
                    <p className="mt-1 font-medium text-on-surface">
                      {getOriginChannelLabel(
                        group.currentDeliveryOrigin,
                        group.businessName,
                        group.logs[0]?.messaging_provider_label,
                      )}
                    </p>
                  </div>
                </div>
              </div>

              <div className="divide-y divide-outline-variant/15">
                {operations.map((operation) => {
                  const firstLog = operation.deliveries[0]

                  return (
                    <article key={operation.key} className="px-4 py-4 sm:px-5">
                      <div className="rounded-3xl border border-outline-variant/20 bg-surface-container-low/40 p-4">
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="inline-flex items-center gap-1 rounded-full border border-outline-variant/35 bg-surface-container px-2.5 py-1 text-on-surface-variant">
                              <Clock3 className="h-3.5 w-3.5" />
                              {formatLogDateTime(operation.createdAt)}
                            </span>
                            <span className="rounded-full border border-outline-variant/35 bg-surface-container px-2.5 py-1 font-semibold text-on-surface">
                              {EVENT_PT[operation.webhookEvent] ?? operation.webhookEvent}
                            </span>
                          </div>

                          <div className="grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
                            <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-low px-3 py-2.5">
                              <p className="text-[11px] uppercase tracking-wide text-outline">Solicitação</p>
                              <p className="mt-1 font-mono text-[11px] text-on-surface">
                                {operation.bookingRequestId ?? 'Sem pedido vinculado'}
                              </p>
                            </div>
                            <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-low px-3 py-2.5">
                              <p className="text-[11px] uppercase tracking-wide text-outline">Resumo</p>
                              <p className="mt-1 text-on-surface">
                                {operation.counts.total} destino(s) · {operation.counts.success} ok ·{' '}
                                {operation.counts.error} erro
                              </p>
                            </div>
                            <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-low px-3 py-2.5">
                              <p className="text-[11px] uppercase tracking-wide text-outline">Canal</p>
                              <p className="mt-1 font-medium text-on-surface">
                                {getOriginChannelLabel(
                                  firstLog.current_delivery_origin,
                                  group.businessName,
                                  firstLog.messaging_provider_label,
                                )}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="mt-4 space-y-3">
                          {operation.deliveries.map((log) => {
                            const preview = deliveryPreview(log)
                            const usedFallback = sentDiffersFromCadastro(log)

                            return (
                              <div
                                key={log.id}
                                className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest px-3 py-3"
                              >
                                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                                  <div className="min-w-0 flex-1 space-y-3">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="rounded-full border border-outline-variant/35 bg-surface-container px-2.5 py-1 text-[11px] text-on-surface-variant">
                                        {AUDIENCE_PT[log.audience] ?? log.audience}
                                      </span>
                                      {usedFallback ? (
                                        <span className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary">
                                          Fallback 9º dígito
                                        </span>
                                      ) : null}
                                    </div>

                                    <LogDeParaBlock log={log} compact />

                                    {log.message_body ? (
                                      <WhatsAppMessagePreview
                                        body={log.message_body}
                                        sentAt={log.created_at}
                                        senderLabel={getLogFromLabel(log).title}
                                        compact
                                      />
                                    ) : null}

                                    {log.recipient_sent && usedFallback ? (
                                      <p className="text-[11px] text-on-surface-variant">
                                        Enviado à Evolution:{' '}
                                        <span className="font-medium text-on-surface">
                                          {formatRecipientSent(log.recipient_sent)}
                                        </span>
                                      </p>
                                    ) : null}

                                    {preview ? (
                                      <p className="line-clamp-2 text-xs text-on-surface-variant">{preview}</p>
                                    ) : log.status === 'success' ? (
                                      <p className="text-xs text-green-700 dark:text-green-300">
                                        Envio concluído.
                                      </p>
                                    ) : log.status === 'skipped' ? (
                                      <p className="inline-flex items-center gap-1 text-xs text-outline">
                                        <MinusCircle className="h-3.5 w-3.5" />
                                        Não aplicável neste destino.
                                      </p>
                                    ) : null}
                                  </div>

                                  <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
                                    <StatusBadge status={log.status} />
                                    <button
                                      type="button"
                                      onClick={() => setSelectedId(log.id)}
                                      className="cursor-pointer rounded-xl border border-primary/30 bg-primary/10 px-3 py-2 text-xs font-semibold text-primary transition hover:bg-primary/15"
                                    >
                                      Ver detalhes
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>

      {selected ? <LogDetailModal log={selected} onClose={() => setSelectedId(null)} /> : null}
    </>
  )
}
