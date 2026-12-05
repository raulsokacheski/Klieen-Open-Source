'use client'

import { useState } from 'react'
import { History } from 'lucide-react'
import type { AdminPushBroadcastHistoryItem } from '@/lib/actions/admin-push'

type Props = {
  items: AdminPushBroadcastHistoryItem[]
}

function formatWhen(iso: string) {
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function AdminPushHistory({ items }: Props) {
  const [expandedId, setExpandedId] = useState<string | null>(null)

  return (
    <section className="space-y-3 rounded-2xl border border-outline-variant/30 bg-surface-container-low/40 p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-on-surface">
        <History className="h-4 w-4" />
        Histórico de envios
      </h2>

      {items.length === 0 ? (
        <p className="text-xs text-outline">Nenhum push manual enviado ainda.</p>
      ) : (
        <ul className="max-h-96 space-y-2 overflow-y-auto">
          {items.map((item) => {
            const open = expandedId === item.id
            const modeLabel =
              item.mode === 'all_with_devices' ? 'Todos do filtro' : 'Selecionados'
            return (
              <li
                key={item.id}
                className="rounded-xl border border-outline-variant/25 bg-surface px-3 py-2.5"
              >
                <button
                  type="button"
                  onClick={() =>
                    setExpandedId((cur) => (cur === item.id ? null : item.id))
                  }
                  className="flex w-full cursor-pointer flex-col gap-1 text-left"
                >
                  <span className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-sm font-medium text-on-surface">{item.title}</span>
                    <span className="text-[11px] text-outline">
                      {formatWhen(item.createdAt)}
                    </span>
                  </span>
                  <span className="text-[11px] text-outline">
                    Por {item.sentByEmail ?? 'admin'} · {modeLabel} · {item.appVariant} ·{' '}
                    {item.delivered}/{item.targetedUsers} entregues
                  </span>
                </button>
                {open && (
                  <div className="mt-2 space-y-2 border-t border-outline-variant/20 pt-2 text-xs text-on-surface-variant">
                    <p className="whitespace-pre-wrap text-on-surface">{item.body}</p>
                    <p>
                      Rota: <span className="font-mono">{item.route}</span>
                    </p>
                    {item.recipientEmails.length > 0 ? (
                      <p>
                        Destinatários ({item.recipientEmails.length}
                        {item.targetedUsers > item.recipientEmails.length
                          ? ` de ${item.targetedUsers}`
                          : ''}
                        ): {item.recipientEmails.join(', ')}
                      </p>
                    ) : (
                      <p>Destinatários: {item.targetedUsers} usuário(s)</p>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
