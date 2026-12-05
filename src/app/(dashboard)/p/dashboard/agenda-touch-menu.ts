import { useCallback, useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'

/** Mesmo breakpoint que Tailwind `md:` — menus por toque longo só no mobile. */
export const AGENDA_TOUCH_MENU_QUERY = '(max-width: 767px)'

export function useAgendaNarrowLayout() {
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia(AGENDA_TOUCH_MENU_QUERY)
    const fn = () => setNarrow(mq.matches)
    fn()
    mq.addEventListener('change', fn)
    return () => mq.removeEventListener('change', fn)
  }, [])
  return narrow
}

export type AgendaPointerPos = { x: number; y: number }

/**
 * Legado: toque longo como “clique direito” no mobile. Na agenda, o fluxo principal
 * passou a usar **toque simples** — este hook permanece disponível para outros usos.
 */
export function useAgendaLongPress(
  enabled: boolean,
  onLongPress: (pos: AgendaPointerPos) => void,
  options?: { delayMs?: number; moveThresholdPx?: number },
) {
  const delayMs = options?.delayMs ?? 500
  const moveThresholdPx = options?.moveThresholdPx ?? 11

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const startRef = useRef<AgendaPointerPos | null>(null)
  const posRef = useRef<AgendaPointerPos>({ x: 0, y: 0 })
  const consumeNextClickRef = useRef(false)

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const onPointerDown = useCallback(
    (e: ReactPointerEvent) => {
      if (!enabled) return
      if (e.pointerType === 'mouse' && e.button !== 0) return
      startRef.current = { x: e.clientX, y: e.clientY }
      posRef.current = { x: e.clientX, y: e.clientY }
      clearTimer()
      timerRef.current = setTimeout(() => {
        timerRef.current = null
        startRef.current = null
        consumeNextClickRef.current = true
        onLongPress({ ...posRef.current })
        if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(12)
      }, delayMs)
    },
    [enabled, onLongPress, delayMs, clearTimer],
  )

  const onPointerMove = useCallback(
    (e: ReactPointerEvent) => {
      if (!enabled || !startRef.current) return
      posRef.current = { x: e.clientX, y: e.clientY }
      const dx = e.clientX - startRef.current.x
      const dy = e.clientY - startRef.current.y
      if (dx * dx + dy * dy > moveThresholdPx * moveThresholdPx) {
        startRef.current = null
        clearTimer()
      }
    },
    [enabled, moveThresholdPx, clearTimer],
  )

  const endPointer = useCallback(() => {
    startRef.current = null
    clearTimer()
  }, [clearTimer])

  /** Se o último gesto foi toque longo (menu aberto), consome o clique sintético e retorna true. */
  const consumeSyntheticClick = useCallback(() => {
    if (!consumeNextClickRef.current) return false
    consumeNextClickRef.current = false
    return true
  }, [])

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: endPointer,
    onPointerCancel: endPointer,
    onPointerLeave: endPointer,
    consumeSyntheticClick,
  }
}
