'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { GripVertical } from 'lucide-react'
import {
  LANDING_SECTION_LABELS,
  type LandingSectionEnabled,
  type LandingSectionKey,
} from '@/lib/landing-types'
import { updateLandingSectionsOrderAndEnabled } from '@/lib/actions/landingPage'
import { ProfileAutoSaveStatus } from '@/app/(b-dashboard)/b/dashboard/profile/ProfileAutoSaveStatus'
import { useDebouncedAutoSave } from '@/app/(b-dashboard)/b/dashboard/profile/useDebouncedAutoSave'
import { useDeferredRouteRefresh } from '@/app/(b-dashboard)/b/dashboard/profile/useDeferredRouteRefresh'

interface Props {
  initialOrder: LandingSectionKey[]
  initialEnabled: LandingSectionEnabled
}

/**
 * Desktop: HTML5 DnD no card (como Prontuários).
 * Touch/coarse pointer: HTML5 costuma não disparar `dragstart` — alça com Pointer Events e índice por ΔY.
 */
export function SectionsSortable({ initialOrder, initialEnabled }: Props) {
  const refreshRoute = useDeferredRouteRefresh()
  const [order, setOrder] = useState<LandingSectionKey[]>(initialOrder)
  const [enabled, setEnabled] = useState<LandingSectionEnabled>(initialEnabled)

  const savePayload = useMemo(() => ({ order, enabled }), [order, enabled])

  const performSave = useCallback(
    async (payload: { order: LandingSectionKey[]; enabled: LandingSectionEnabled }) =>
      updateLandingSectionsOrderAndEnabled(payload),
    [],
  )

  const { status, errorMessage } = useDebouncedAutoSave({
    values: savePayload,
    save: performSave,
    onSuccess: refreshRoute,
  })

  const [isCoarsePointer, setIsCoarsePointer] = useState(false)

  const [dragKey, setDragKey] = useState<LandingSectionKey | null>(null)
  const [dragOverKey, setDragOverKey] = useState<LandingSectionKey | null>(null)
  const dragKeyRef = useRef<LandingSectionKey | null>(null)

  const [pointerDragKey, setPointerDragKey] = useState<LandingSectionKey | null>(null)
  const orderRef = useRef(order)
  const pointerDragKeyRef = useRef<LandingSectionKey | null>(null)
  const listRef = useRef<HTMLUListElement | null>(null)
  /** Ancora no início do arraste: índice alvo = anchorIndex + round(dy / step) — evita “grudar” ao descer quando o layout refaz após cada swap. */
  const pointerAnchorYRef = useRef(0)
  const pointerAnchorIndexRef = useRef(0)
  const avgRowStepRef = useRef(64)

  useEffect(() => {
    orderRef.current = order
  }, [order])

  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)')
    const sync = () => setIsCoarsePointer(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  function resetDrag() {
    dragKeyRef.current = null
    setDragKey(null)
    setDragOverKey(null)
  }

  function resetPointerDrag() {
    pointerDragKeyRef.current = null
    setPointerDragKey(null)
  }

  function handleDragStart(e: React.DragEvent, key: LandingSectionKey) {
    const t = e.target as HTMLElement
    const blockedByInteractive = !!t.closest('button, input, label, [data-no-drag]')
    if (blockedByInteractive) {
      e.preventDefault()
      return
    }
    dragKeyRef.current = key
    setDragKey(key)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', key)
  }

  function handleDragOver(e: React.DragEvent, key: LandingSectionKey) {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    const dk = dragKeyRef.current
    if (dk !== null && dk !== key) {
      setDragOverKey(key)
    }
  }

  function handleDrop(e: React.DragEvent, targetKey: LandingSectionKey) {
    e.preventDefault()
    const fromKey = dragKeyRef.current
    if (!fromKey || fromKey === targetKey) {
      resetDrag()
      return
    }
    setOrder((prev) => {
      const arr = [...prev]
      const from = arr.indexOf(fromKey)
      const to = arr.indexOf(targetKey)
      if (from === -1 || to === -1) return prev
      const [item] = arr.splice(from, 1)
      arr.splice(to, 0, item)
      orderRef.current = arr
      return arr
    })
    resetDrag()
  }

  function handleDragEnd() {
    resetDrag()
  }

  /* ─── Pointer (touch / coarse) ─── */

  function moveItemToIndex(from: LandingSectionKey, toIndex: number) {
    setOrder((prev) => {
      const fromIdx = prev.indexOf(from)
      if (fromIdx === -1 || toIndex < 0 || toIndex >= prev.length) return prev
      if (fromIdx === toIndex) return prev

      const next = [...prev]
      next.splice(fromIdx, 1)
      next.splice(toIndex, 0, from)

      const orderUnchanged =
        next.length === prev.length && next.every((k, i) => k === prev[i])
      if (orderUnchanged) return prev

      orderRef.current = next
      return next
    })
  }

  function handleGripPointerDown(e: React.PointerEvent, key: LandingSectionKey) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    e.preventDefault()
    pointerDragKeyRef.current = key
    setPointerDragKey(key)
    pointerAnchorYRef.current = e.clientY
    pointerAnchorIndexRef.current = orderRef.current.indexOf(key)
    const ul = listRef.current
    const len = orderRef.current.length
    if (ul && len > 0) {
      const h = ul.getBoundingClientRect().height
      avgRowStepRef.current = Math.max(32, h / len)
    } else {
      avgRowStepRef.current = 64
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  function handleGripPointerMove(e: React.PointerEvent) {
    const from = pointerDragKeyRef.current
    if (!from) return
    const ord = orderRef.current
    const n = ord.length
    const dy = e.clientY - pointerAnchorYRef.current
    const step = avgRowStepRef.current
    let target = pointerAnchorIndexRef.current + Math.round(dy / step)
    target = Math.max(0, Math.min(n - 1, target))
    const cur = ord.indexOf(from)
    if (cur === target) return
    moveItemToIndex(from, target)
    /* Recalibra após cada swap para evitar oscilação de índice com round(dy/step) e ref desatualizado. */
    pointerAnchorYRef.current = e.clientY
    pointerAnchorIndexRef.current = target
  }

  function endGripPointerDrag(e: React.PointerEvent) {
    if (pointerDragKeyRef.current === null) return
    resetPointerDrag()
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      /* já liberado */
    }
  }

  function moveBy(key: LandingSectionKey, delta: number) {
    setOrder((prev) => {
      const idx = prev.indexOf(key)
      const target = idx + delta
      if (idx === -1 || target < 0 || target >= prev.length) return prev
      const next = [...prev]
      next.splice(idx, 1)
      next.splice(target, 0, key)
      orderRef.current = next
      return next
    })
  }

  function toggleEnabled(key: LandingSectionKey, value: boolean) {
    setEnabled((prev) => ({ ...prev, [key]: value }))
  }

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <ProfileAutoSaveStatus status={status} errorMessage={errorMessage} />

      <p className="text-[11px] text-on-surface-variant">
        {isCoarsePointer ? (
          <>
            Segure a <strong className="font-semibold text-on-surface">alça ⋮</strong> ao lado do nome e
            arraste para cima ou para baixo. Setas ↑↓ movem uma posição.
          </>
        ) : (
          <>
            Arraste pela <strong className="font-semibold text-on-surface">área do nome</strong> ou solte
            sobre outro card (como em Prontuários). Setas ↑↓ movem uma posição.
          </>
        )}
      </p>
      <ul
        ref={listRef}
        className="relative space-y-2"
        onDragOver={(e) => e.preventDefault()}
      >
        {order.map((key, idx) => {
          const isHtml5Dragging = !isCoarsePointer && dragKey === key
          const isPointerDragging = isCoarsePointer && pointerDragKey === key
          const isDragOver =
            !isCoarsePointer && dragOverKey === key && dragKey !== null && dragKey !== key

          const borderClass = isDragOver
            ? 'border-primary bg-primary/5'
            : 'border-outline-variant/40 bg-surface-container-low/30'

          const grabContent = (
            <>
              <GripVertical className="pointer-events-none h-5 w-5 shrink-0 text-outline sm:h-4 sm:w-4" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-on-surface">{LANDING_SECTION_LABELS[key]}</p>
                <p className="text-[11px] text-on-surface-variant">#{key}</p>
              </div>
            </>
          )

          return (
            <li
              key={key}
              draggable={!isCoarsePointer}
              onDragStart={!isCoarsePointer ? (e) => handleDragStart(e, key) : undefined}
              onDragOver={!isCoarsePointer ? (e) => handleDragOver(e, key) : undefined}
              onDrop={!isCoarsePointer ? (e) => handleDrop(e, key) : undefined}
              onDragEnd={!isCoarsePointer ? handleDragEnd : undefined}
              className={[
                'relative flex flex-col gap-3 rounded-2xl border p-3 transition-all select-none sm:flex-row sm:items-center sm:gap-3',
                borderClass,
                isCoarsePointer && isPointerDragging
                  ? 'z-30 will-change-transform -translate-y-2 scale-[1.02] border-primary/50 bg-surface-container-lowest shadow-[0_14px_32px_rgba(0,80,97,0.2)] ring-2 ring-primary/25 dark:shadow-[0_14px_36px_rgba(0,0,0,0.45)]'
                  : '',
                !isCoarsePointer && isHtml5Dragging ? 'opacity-40' : '',
              ].join(' ')}
            >
              {isCoarsePointer ? (
                <button
                  type="button"
                  aria-label={`Arrastar ${LANDING_SECTION_LABELS[key]}`}
                  className="flex min-h-[44px] min-w-0 flex-1 cursor-grab touch-none items-center gap-3 rounded-lg text-left active:cursor-grabbing"
                  onPointerDown={(e) => handleGripPointerDown(e, key)}
                  onPointerMove={handleGripPointerMove}
                  onPointerUp={endGripPointerDrag}
                  onPointerCancel={endGripPointerDrag}
                  onLostPointerCapture={() => resetPointerDrag()}
                >
                  {grabContent}
                </button>
              ) : (
                <div
                  className="flex min-h-[44px] min-w-0 flex-1 cursor-grab items-center gap-3 rounded-lg active:cursor-grabbing"
                  style={{ cursor: 'grab' }}
                >
                  {grabContent}
                </div>
              )}

              <div
                data-no-drag
                className="flex flex-wrap items-center justify-between gap-3 sm:justify-end sm:gap-2"
                onMouseDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
              >
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    draggable={false}
                    onClick={() => moveBy(key, -1)}
                    disabled={idx === 0}
                    className="cursor-pointer rounded-lg px-3 py-2 text-xs text-on-surface-variant hover:bg-primary/10 hover:text-primary disabled:cursor-not-allowed disabled:opacity-30"
                    aria-label="Mover para cima"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    draggable={false}
                    onClick={() => moveBy(key, 1)}
                    disabled={idx === order.length - 1}
                    className="cursor-pointer rounded-lg px-3 py-2 text-xs text-on-surface-variant hover:bg-primary/10 hover:text-primary disabled:cursor-not-allowed disabled:opacity-30"
                    aria-label="Mover para baixo"
                  >
                    ↓
                  </button>
                </div>

                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    draggable={false}
                    checked={enabled[key]}
                    onChange={(e) => toggleEnabled(key, e.target.checked)}
                    className="cursor-pointer"
                  />
                  <span className="text-xs font-semibold text-on-surface-variant">
                    {enabled[key] ? 'Ativa' : 'Inativa'}
                  </span>
                </label>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
