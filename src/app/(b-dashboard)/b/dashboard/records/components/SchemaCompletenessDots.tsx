'use client'

import { CheckCircle2, Circle } from 'lucide-react'
import type { CompletenessItem } from './schema-completeness'

export function SchemaCompletenessDots({
  items,
  className = '',
}: {
  items: CompletenessItem[]
  className?: string
}) {
  const done = items.filter(i => i.done).length
  const statusText =
    items.length === 1
      ? items[0]!.done
        ? 'Com módulo'
        : 'Adicionar módulo'
      : `${done}/${items.length} itens`

  return (
    <div className={`flex items-center gap-2 ${className}`.trim()}>
      <div className="flex items-center gap-1">
        {items.map(item =>
          item.done ? (
            <CheckCircle2
              key={item.label}
              className="h-3.5 w-3.5 shrink-0 text-green-500 dark:text-green-400"
              aria-label={`${item.label}: ok`}
            />
          ) : (
            <Circle
              key={item.label}
              className="h-3.5 w-3.5 shrink-0 text-outline-variant/50"
              aria-label={`${item.label}: pendente`}
            />
          ),
        )}
      </div>
      <p className="text-[10px] leading-none text-on-surface-variant/70">{statusText}</p>
    </div>
  )
}
