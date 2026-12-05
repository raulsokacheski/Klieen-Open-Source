'use client'

import { useDroppable } from '@dnd-kit/core'

/** Linha de inserção entre módulos/campos — `index` = posição antes da qual o item será inserido. */
export function InsertDropSlot({
  id,
  label,
}: {
  id: string
  label?: string
}) {
  const { setNodeRef, isOver, active } = useDroppable({ id })

  const showLine = isOver && active

  return (
    <div
      ref={setNodeRef}
      className="group relative flex min-h-[20px] items-center py-1 sm:min-h-[12px] sm:py-0.5"
      aria-label={label}
    >
      <div
        className={`pointer-events-none absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full transition-all duration-150 ${
          showLine
            ? 'bg-primary shadow-[0_0_0_3px_rgba(0,80,97,0.15)]'
            : 'bg-transparent group-hover:bg-outline-variant/25'
        }`}
      />
      {showLine && (
        <span className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-on-primary">
          Soltar aqui
        </span>
      )}
    </div>
  )
}
