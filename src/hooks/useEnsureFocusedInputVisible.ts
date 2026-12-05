'use client'

import { useEffect, type RefObject } from 'react'

const MOBILE_MQ = '(max-width: 767px)'
const KEYBOARD_COVER_PX = 120
const FOCUS_SCROLL_DELAYS_MS = [50, 280, 450] as const

function isTextEntryTarget(target: EventTarget | null): target is HTMLElement {
  if (!(target instanceof HTMLElement)) return false
  if (target instanceof HTMLTextAreaElement) return !target.readOnly && !target.disabled
  if (target instanceof HTMLSelectElement) return !target.disabled
  if (target instanceof HTMLInputElement) {
    if (target.readOnly || target.disabled) return false
    const type = (target.type || 'text').toLowerCase()
    if (
      [
        'button',
        'submit',
        'reset',
        'checkbox',
        'radio',
        'file',
        'hidden',
        'image',
        'range',
        'color',
      ].includes(type)
    ) {
      return false
    }
    return true
  }
  return target.isContentEditable
}

function visibleViewportBounds() {
  const vv = window.visualViewport
  if (vv) {
    return {
      top: vv.offsetTop,
      bottom: vv.offsetTop + vv.height,
      height: vv.height,
    }
  }
  return { top: 0, bottom: window.innerHeight, height: window.innerHeight }
}

/** Empurra o scroll do container para o campo focado ficar acima do teclado. */
export function scrollFocusedFieldIntoView(
  scrollParent: HTMLElement,
  field: HTMLElement,
  options?: { bottomReservePx?: number; topReservePx?: number },
) {
  const { top: visTop, bottom: visBottom } = visibleViewportBounds()
  const topReserve = options?.topReservePx ?? 96
  const bottomReserve = options?.bottomReservePx ?? 24
  const pad = 12

  const rect = field.getBoundingClientRect()
  const safeTop = visTop + topReserve + pad
  const safeBottom = visBottom - bottomReserve - pad

  if (rect.bottom > safeBottom) {
    scrollParent.scrollTop += rect.bottom - safeBottom
    return
  }
  if (rect.top < safeTop) {
    scrollParent.scrollTop -= safeTop - rect.top
  }
}

export function isMobileKeyboardLikelyOpen(): boolean {
  const vv = window.visualViewport
  if (!vv) return false
  const covered = window.innerHeight - vv.height - vv.offsetTop
  return covered > KEYBOARD_COVER_PX
}

/**
 * No mobile, quando um campo de texto recebe foco, rola o container
 * para o teclado não cobrir o input (layout com scroll interno + bottom nav).
 */
export function useEnsureFocusedInputVisible(
  scrollParentRef: RefObject<HTMLElement | null>,
  options?: {
    enabled?: boolean
    /** Chamado quando o teclado virtual parece abrir/fechar. */
    onKeyboardOpenChange?: (open: boolean) => void
    topReservePx?: number
    /** Reserva inferior extra (ex.: bottom nav) quando o teclado está fechado. */
    closedBottomReservePx?: number
  },
) {
  const enabled = options?.enabled ?? true
  const onKeyboardOpenChange = options?.onKeyboardOpenChange
  const topReservePx = options?.topReservePx ?? 96
  const closedBottomReservePx = options?.closedBottomReservePx ?? 72

  useEffect(() => {
    if (!enabled) return
    if (typeof window === 'undefined') return
    if (!window.matchMedia(MOBILE_MQ).matches) return

    const scrollParent = scrollParentRef.current
    if (!scrollParent) return

    let activeField: HTMLElement | null = null
    let timers: number[] = []

    const clearTimers = () => {
      for (const id of timers) window.clearTimeout(id)
      timers = []
    }

    const runScroll = () => {
      const parent = scrollParentRef.current
      if (!parent || !activeField || !document.contains(activeField)) return
      if (document.activeElement !== activeField) return
      scrollFocusedFieldIntoView(parent, activeField, {
        topReservePx,
        bottomReservePx: isMobileKeyboardLikelyOpen()
          ? 16
          : closedBottomReservePx,
      })
    }

    const scheduleScroll = () => {
      clearTimers()
      for (const delay of FOCUS_SCROLL_DELAYS_MS) {
        timers.push(window.setTimeout(runScroll, delay))
      }
    }

    const onFocusIn = (e: FocusEvent) => {
      if (!isTextEntryTarget(e.target)) return
      activeField = e.target
      scheduleScroll()
    }

    const onFocusOut = () => {
      window.setTimeout(() => {
        if (!isTextEntryTarget(document.activeElement)) {
          activeField = null
          clearTimers()
        }
      }, 0)
    }

    const syncKeyboard = () => {
      onKeyboardOpenChange?.(isMobileKeyboardLikelyOpen())
      if (activeField) runScroll()
    }

    scrollParent.addEventListener('focusin', onFocusIn)
    scrollParent.addEventListener('focusout', onFocusOut)

    const vv = window.visualViewport
    vv?.addEventListener('resize', syncKeyboard)
    vv?.addEventListener('scroll', syncKeyboard)

    return () => {
      clearTimers()
      scrollParent.removeEventListener('focusin', onFocusIn)
      scrollParent.removeEventListener('focusout', onFocusOut)
      vv?.removeEventListener('resize', syncKeyboard)
      vv?.removeEventListener('scroll', syncKeyboard)
    }
  }, [
    closedBottomReservePx,
    enabled,
    onKeyboardOpenChange,
    scrollParentRef,
    topReservePx,
  ])
}
