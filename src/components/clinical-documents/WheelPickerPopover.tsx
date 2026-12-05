'use client'

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

const POPOVER_HEIGHT_PX = 180
/** Largura da barra ▲/▼ do WheelPicker — somada ao widthPx no desktop. */
const WHEEL_STEP_RAIL_PX = 40
const OPEN_GRACE_MS = 200
/**
 * Roleta em bottom sheet no telefone e no tablet.
 * iPad retrato é 768px — `(max-width: 767px)` sozinho abre o teclado decimal
 * sem tecla de menos. `(hover: none) and (pointer: coarse)` pega touch
 * (iPad, Android tablet) mesmo em telas largas.
 */
const MOBILE_MQ =
  '(max-width: 767px), ((hover: none) and (pointer: coarse))'

type PopoverPosition = {
  top: number
  left: number
}

function computePopoverPosition(
  anchor: HTMLElement,
  widthPx: number,
): PopoverPosition {
  const rect = anchor.getBoundingClientRect()
  const margin = 8
  let top = rect.bottom + 4
  let left = rect.left + rect.width / 2

  if (top + POPOVER_HEIGHT_PX > window.innerHeight - margin) {
    top = Math.max(margin, rect.top - POPOVER_HEIGHT_PX - 4)
  }

  const half = widthPx / 2
  left = Math.min(
    window.innerWidth - margin - half,
    Math.max(margin + half, left),
  )

  return { top, left }
}

function subscribeMobile(cb: () => void) {
  const mq = window.matchMedia(MOBILE_MQ)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}

/** Bottom sheet / sem teclado virtual nos pickers clínicos (≤767px). */
export function useIsMobileWheelSheet() {
  return useSyncExternalStore(
    subscribeMobile,
    () => window.matchMedia(MOBILE_MQ).matches,
    () => false,
  )
}

type WheelPickerManualEntry = {
  value: string
  onChange: (value: string) => void
  inputMode?: 'decimal' | 'numeric' | 'text'
  placeholder?: string
  /** Teclado decimal do tablet/iOS não tem tecla −. */
  onToggleSign?: () => void
}

type WheelPickerQuickChoice = {
  value: string
  label: string
}

type WheelPickerPopoverProps = {
  open: boolean
  anchorRef: RefObject<HTMLElement | null>
  onClose: () => void
  widthPx: number
  popoverId: string
  ariaLabel?: string
  /** Título do bottom sheet no mobile. */
  title?: string
  children: ReactNode
  onArrowUp?: () => void
  onArrowDown?: () => void
  onEnter?: () => void
  /** Mobile: permite alternar roleta ↔ digitação. */
  manualEntry?: WheelPickerManualEntry
  /** Mobile: atalhos (ex.: ?) além da roleta. */
  quickChoices?: WheelPickerQuickChoice[]
  onQuickChoice?: (value: string) => void
  selectedQuickValue?: string
}

export function WheelPickerPopover({
  open,
  anchorRef,
  onClose,
  widthPx,
  popoverId,
  ariaLabel,
  title,
  children,
  onArrowUp,
  onArrowDown,
  onEnter,
  manualEntry,
  quickChoices,
  onQuickChoice,
  selectedQuickValue,
}: WheelPickerPopoverProps) {
  const popoverRef = useRef<HTMLDivElement>(null)
  const manualInputRef = useRef<HTMLInputElement>(null)
  const openedAtRef = useRef(0)
  const [position, setPosition] = useState<PopoverPosition | null>(null)
  const [typingMode, setTypingMode] = useState(false)
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  )
  const isMobile = useIsMobileWheelSheet()

  const desktopWidthPx = widthPx + WHEEL_STEP_RAIL_PX

  const updatePosition = useCallback(() => {
    if (isMobile) return
    const anchor = anchorRef.current
    if (!anchor) return
    setPosition(computePopoverPosition(anchor, desktopWidthPx))
  }, [anchorRef, desktopWidthPx, isMobile])

  useEffect(() => {
    if (!open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset ao fechar popover
      setPosition(null)
      setTypingMode(false)
      return
    }

    openedAtRef.current = Date.now()
    updatePosition()

    if (isMobile) return

    const onScrollCapture = (e: Event) => {
      const target = e.target as Node | null
      if (popoverRef.current?.contains(target)) return
      if (anchorRef.current?.contains(target)) return
      updatePosition()
    }

    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', onScrollCapture, true)

    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', onScrollCapture, true)
    }
  }, [open, updatePosition, anchorRef, isMobile])

  useEffect(() => {
    if (!open || !typingMode) return
    const t = window.setTimeout(() => {
      manualInputRef.current?.focus()
      manualInputRef.current?.select()
    }, 50)
    return () => window.clearTimeout(t)
  }, [open, typingMode])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as Node | null
      const inPopover =
        popoverRef.current?.contains(target) ||
        anchorRef.current?.contains(target)

      if (e.key === 'Escape') {
        onClose()
        return
      }

      if (!inPopover && !isMobile) return

      // Em modo digitar, Enter confirma; setas ficam para o input.
      if (typingMode && manualEntry) {
        if (e.key === 'Enter') {
          e.preventDefault()
          onClose()
        }
        return
      }

      if (e.key === 'Enter' && onEnter) {
        e.preventDefault()
        onEnter()
        return
      }
      if (e.key === 'ArrowUp' && onArrowUp) {
        e.preventDefault()
        onArrowUp()
        return
      }
      if (e.key === 'ArrowDown' && onArrowDown) {
        e.preventDefault()
        onArrowDown()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [
    open,
    onClose,
    onEnter,
    onArrowUp,
    onArrowDown,
    anchorRef,
    isMobile,
    typingMode,
    manualEntry,
  ])

  useEffect(() => {
    if (!open) return
    const onDocPointerDown = (e: PointerEvent) => {
      if (Date.now() - openedAtRef.current < OPEN_GRACE_MS) return
      const target = e.target as Node
      if (anchorRef.current?.contains(target)) return
      if (popoverRef.current?.contains(target)) return
      // Mobile sheet: só fecha pelo backdrop / Confirmar / X (não por pointer fora genérico no body do sheet)
      if (isMobile) return
      onClose()
    }
    document.addEventListener('pointerdown', onDocPointerDown)
    return () => document.removeEventListener('pointerdown', onDocPointerDown)
  }, [open, onClose, anchorRef, isMobile])

  useEffect(() => {
    if (!open || !isMobile) {
      document.body.style.overflow = ''
      return
    }
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [open, isMobile])

  if (!open || !mounted) return null
  if (!isMobile && !position) return null

  if (isMobile) {
    const heading = title || ariaLabel || 'Selecionar'
    return createPortal(
      <div className="fixed inset-0 z-[200] flex items-end justify-center sm:items-center">
        <button
          type="button"
          className="absolute inset-0 cursor-default bg-inverse-surface/50 backdrop-blur-[2px]"
          aria-label="Fechar"
          onClick={onClose}
        />
        <div
          id={popoverId}
          ref={popoverRef}
          role="dialog"
          aria-modal="true"
          aria-label={heading}
          className="relative z-10 flex w-full max-w-md flex-col rounded-t-3xl border border-outline-variant/40 bg-surface-container-lowest shadow-xl sm:rounded-3xl pb-[max(1rem,env(safe-area-inset-bottom))]"
          onWheel={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
        >
          <div className="flex flex-col items-center pt-2 sm:hidden" aria-hidden>
            <span className="h-1 w-10 rounded-full bg-outline-variant/70" />
          </div>

          <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-3">
            <h2 className="text-base font-bold text-on-surface">{heading}</h2>
            <button
              type="button"
              onClick={onClose}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container"
              aria-label="Fechar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {(manualEntry || (quickChoices && quickChoices.length > 0)) ? (
            <div className="flex items-center justify-between gap-3 px-4 pb-2">
              {manualEntry ? (
                <button
                  type="button"
                  onClick={() => setTypingMode((v) => !v)}
                  className="cursor-pointer text-sm font-semibold text-primary hover:underline"
                >
                  {typingMode ? 'Usar roleta' : 'Digitar valor'}
                </button>
              ) : (
                <span />
              )}
              {quickChoices && quickChoices.length > 0 ? (
                <div className="flex items-center gap-2">
                  {quickChoices.map((choice) => {
                    const selected = selectedQuickValue === choice.value
                    return (
                      <button
                        type="button"
                        key={choice.value}
                        onClick={() => onQuickChoice?.(choice.value)}
                        aria-pressed={selected}
                        aria-label={`Escolher ${choice.label}`}
                        className={`inline-flex h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border-2 px-4 text-lg font-bold transition-colors ${
                          selected
                            ? 'border-primary bg-primary text-on-primary'
                            : 'border-primary/50 bg-primary/10 text-primary hover:border-primary hover:bg-primary/15'
                        }`}
                      >
                        {choice.label}
                      </button>
                    )
                  })}
                </div>
              ) : null}
            </div>
          ) : null}

          {typingMode && manualEntry ? (
            <div className="flex items-stretch gap-2 px-4 py-3">
              {manualEntry.onToggleSign ? (
                <button
                  type="button"
                  onClick={manualEntry.onToggleSign}
                  aria-label="Inverter sinal"
                  className="inline-flex h-12 w-14 shrink-0 cursor-pointer items-center justify-center rounded-xl border-2 border-primary/50 bg-primary/10 text-xl font-bold text-primary hover:border-primary hover:bg-primary/15"
                >
                  ±
                </button>
              ) : null}
              <input
                ref={manualInputRef}
                type="text"
                inputMode={manualEntry.inputMode ?? 'decimal'}
                value={manualEntry.value}
                placeholder={manualEntry.placeholder ?? 'Digite o valor'}
                onChange={(e) => manualEntry.onChange(e.target.value)}
                className="min-w-0 flex-1 rounded-xl border border-outline-variant bg-surface-container-lowest px-3 py-3 text-center text-base tabular-nums outline-none focus:border-primary focus:ring-1 focus:ring-primary/40"
              />
            </div>
          ) : (
            <div className="mx-auto w-full max-w-[11rem] px-4 py-2">{children}</div>
          )}

          <div className="px-4 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-12 w-full cursor-pointer items-center justify-center rounded-xl bg-primary text-sm font-bold text-on-primary shadow-sm transition-colors hover:bg-primary/90"
            >
              Confirmar
            </button>
          </div>
        </div>
      </div>,
      document.body,
    )
  }

  return createPortal(
    <div
      id={popoverId}
      ref={popoverRef}
      role="listbox"
      aria-label={ariaLabel}
      className="fixed z-[200] overflow-hidden rounded-xl border border-outline-variant/40 bg-surface-container-lowest shadow-lg overscroll-contain"
      style={{
        top: position!.top,
        left: position!.left,
        width: desktopWidthPx,
        transform: 'translateX(-50%)',
      }}
      onWheel={(e) => e.stopPropagation()}
      onTouchMove={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.preventDefault()}
    >
      {children}
    </div>,
    document.body,
  )
}
