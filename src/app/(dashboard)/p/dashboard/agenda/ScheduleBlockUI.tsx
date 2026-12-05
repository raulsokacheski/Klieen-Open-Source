'use client'

import type { MouseEvent, ReactNode } from 'react'
import { Bookmark, CalendarCheck, CalendarDays, Eye, Loader2, Lock, Phone, Trash2, UserRound, X } from 'lucide-react'
import type { ScheduleBlockDTO, ScheduleBlockKind } from '@/lib/actions/schedule-blocks'
import type { AgendaGridSlot } from './agenda-grid-slots'
import {
  ScheduleBlockTimeRangePicker,
  scheduleBlockTimeRangeIsValid,
} from './ScheduleBlockTimeRangePicker'

const FIELD_CLASS =
  'mt-1 w-full rounded-lg border border-outline-variant/40 bg-surface-container-high px-3 py-2 text-sm text-on-surface placeholder:text-outline transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25'

function formatBlockDateShort(isoDate: string): string {
  const raw = isoDate.slice(0, 10)
  const [y, m, d] = raw.split('-').map(Number)
  if (!y || !m || !d) return isoDate
  const date = new Date(y, m - 1, d)
  return date.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' })
}

export const HOLD_STRIPE =
  '[background-image:repeating-linear-gradient(315deg,_rgba(245,158,11,0.22)_0,_rgba(245,158,11,0.22)_4px,_transparent_4px,_transparent_8px)] dark:[background-image:repeating-linear-gradient(315deg,_rgba(251,191,36,0.3)_0,_rgba(251,191,36,0.3)_4px,_transparent_4px,_transparent_8px)]'

export type ScheduleHoldFormFields = {
  name: string
  phone: string
  convenio: string
}

export function scheduleBlocksForSlot(
  blocks: ScheduleBlockDTO[],
  isoDate: string,
  slot: AgendaGridSlot,
  touchesSlot: (block: ScheduleBlockDTO, date: string, slot: AgendaGridSlot) => boolean,
): ScheduleBlockDTO[] {
  return blocks
    .filter((b) => touchesSlot(b, isoDate, slot))
    .sort((a, b) => a.start_time.localeCompare(b.start_time))
}

/** @deprecated Use scheduleBlocksForSlot */
export function scheduleBlocksForHour(
  blocks: ScheduleBlockDTO[],
  isoDate: string,
  hour: number,
  touchesHour: (block: ScheduleBlockDTO, date: string, h: number) => boolean,
): ScheduleBlockDTO[] {
  return scheduleBlocksForSlot(blocks, isoDate, { hour, minute: 0 }, (block, date, slot) =>
    touchesHour(block, date, slot.hour),
  )
}

export function slotHasHoldBlock(
  blocks: ScheduleBlockDTO[],
  isoDate: string,
  slot: AgendaGridSlot,
  touchesSlot: (block: ScheduleBlockDTO, date: string, slot: AgendaGridSlot) => boolean,
): boolean {
  return scheduleBlocksForSlot(blocks, isoDate, slot, touchesSlot).some((b) => b.block_kind === 'hold')
}

export function slotHasHardBlock(
  blocks: ScheduleBlockDTO[],
  isoDate: string,
  slot: AgendaGridSlot,
  touchesSlot: (block: ScheduleBlockDTO, date: string, slot: AgendaGridSlot) => boolean,
): boolean {
  return scheduleBlocksForSlot(blocks, isoDate, slot, touchesSlot).some((b) => b.block_kind === 'block')
}

/** @deprecated Use slotHasHoldBlock */
export function hourHasHoldBlock(
  blocks: ScheduleBlockDTO[],
  isoDate: string,
  hour: number,
  touchesHour: (block: ScheduleBlockDTO, date: string, h: number) => boolean,
): boolean {
  return slotHasHoldBlock(blocks, isoDate, { hour, minute: 0 }, (block, date, slot) =>
    touchesHour(block, date, slot.hour),
  )
}

/** @deprecated Use slotHasHardBlock */
export function hourHasHardBlock(
  blocks: ScheduleBlockDTO[],
  isoDate: string,
  hour: number,
  touchesHour: (block: ScheduleBlockDTO, date: string, h: number) => boolean,
): boolean {
  return slotHasHardBlock(blocks, isoDate, { hour, minute: 0 }, (block, date, slot) =>
    touchesHour(block, date, slot.hour),
  )
}

function formatHoldPhoneDisplay(phone: string): string {
  const d = phone.replace(/\D/g, '')
  if (d.length === 13 && d.startsWith('55')) {
    const local = d.slice(2)
    if (local.length === 11) {
      return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`
    }
    if (local.length === 10) {
      return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`
    }
  }
  return phone
}

function holdChipTitle(block: ScheduleBlockDTO): string {
  const parts = ['Pré-reserva', `${block.start_time}–${block.end_time}`]
  if (block.hold_contact_name?.trim()) parts.push(block.hold_contact_name.trim())
  if (block.hold_contact_phone) parts.push(formatHoldPhoneDisplay(block.hold_contact_phone))
  if (block.hold_convenio?.trim()) parts.push(`Convênio: ${block.hold_convenio.trim()}`)
  if (block.reason?.trim()) parts.push(block.reason.trim())
  return parts.join(' · ')
}

function holdChipDetail(block: ScheduleBlockDTO): string {
  const parts: string[] = []
  if (block.hold_convenio?.trim()) parts.push(block.hold_convenio.trim())
  if (block.reason?.trim()) parts.push(block.reason.trim())
  if (parts.length > 0) return parts.join(' · ')
  if (block.hold_contact_phone) return formatHoldPhoneDisplay(block.hold_contact_phone)
  return 'Sem detalhes'
}

interface ScheduleBlockHourChipProps {
  block: ScheduleBlockDTO
  onClick?: (block: ScheduleBlockDTO) => void
  onContextMenu?: (block: ScheduleBlockDTO, event: MouseEvent<HTMLButtonElement>) => void
}

export function ScheduleBlockHourChip({ block, onClick, onContextMenu }: ScheduleBlockHourChipProps) {
  const isHold = block.block_kind === 'hold'
  const label = isHold ? 'Pré-reserva' : 'Bloqueado'
  const timeRange = `${block.start_time}–${block.end_time}`
  const primaryLine = isHold
    ? block.hold_contact_name?.trim() || label
    : block.reason?.trim() || timeRange
  const detail = isHold ? holdChipDetail(block) : block.reason?.trim() || timeRange
  const title = isHold ? holdChipTitle(block) : `${label} · ${timeRange}${block.reason ? ` · ${block.reason}` : ''}`

  return (
    <button
      type="button"
      data-schedule-block-chip
      title={title}
      onClick={(ev) => {
        ev.stopPropagation()
        onClick?.(block)
      }}
      onContextMenu={(ev) => {
        ev.preventDefault()
        ev.stopPropagation()
        onContextMenu?.(block, ev)
      }}
      className={[
        'w-full rounded-lg border px-2 py-1.5 text-left text-[10px] leading-snug transition-colors cursor-pointer',
        isHold
          ? 'border-amber-300/80 bg-amber-50 text-amber-950 dark:border-amber-600/50 dark:bg-amber-950/40 dark:text-amber-100 hover:bg-amber-100/90 dark:hover:bg-amber-900/50'
          : 'border-red-300/60 bg-red-50/90 text-red-950 dark:border-red-700/40 dark:bg-red-950/35 dark:text-red-100 hover:bg-red-100/80 dark:hover:bg-red-900/40',
      ].join(' ')}
    >
      <span className="block font-bold uppercase tracking-wide opacity-80">{label}</span>
      <span className="block font-semibold tabular-nums">{timeRange}</span>
      <span className="block truncate font-medium">{primaryLine}</span>
      {isHold && (block.hold_contact_name?.trim() || block.hold_contact_phone) ? (
        <span className="block truncate text-[9px] opacity-90">{detail}</span>
      ) : null}
      {!isHold && block.reason?.trim() ? (
        <span className="block truncate text-[9px] opacity-90">{detail}</span>
      ) : null}
    </button>
  )
}

/** Motivo genérico gravado quando o usuário fecha o dia sem texto. */
const DEFAULT_CLOSED_DAY_REASON = 'Dia fechado (agenda)'

/** Motivo legível para chip/tooltip (ignora placeholder padrão). */
export function closedDayReasonDisplay(reason: string | null | undefined): string | null {
  const trimmed = reason?.trim()
  if (!trimmed) return null
  if (trimmed === DEFAULT_CLOSED_DAY_REASON) return null
  return trimmed
}

interface ClosedDayReasonChipProps {
  reason?: string | null
  /** Compacto para cabeçalho semanal / células do mês. */
  compact?: boolean
}

/** Chip visual do dia fechado — mesmo idioma do bloqueio de horário. */
export function ClosedDayReasonChip({ reason, compact = false }: ClosedDayReasonChipProps) {
  const displayReason = closedDayReasonDisplay(reason)
  const title = displayReason ? `Fechado · ${displayReason}` : 'Fechado'

  if (compact) {
    return (
      <span
        title={title}
        className="inline-flex max-w-full items-center gap-1 truncate rounded border border-red-300/60 bg-red-50/90 px-1.5 py-0.5 text-[9px] font-semibold leading-tight text-red-950 dark:border-red-700/40 dark:bg-red-950/35 dark:text-red-100"
      >
        <span className="shrink-0 uppercase tracking-wide opacity-80">Fechado</span>
        {displayReason ? <span className="min-w-0 truncate font-medium">{displayReason}</span> : null}
      </span>
    )
  }

  return (
    <div
      data-closed-day-chip
      title={title}
      className="w-full rounded-lg border border-red-300/60 bg-red-50/90 px-2 py-1.5 text-left text-[10px] leading-snug text-red-950 dark:border-red-700/40 dark:bg-red-950/35 dark:text-red-100"
    >
      <span className="block font-bold uppercase tracking-wide opacity-80">Fechado</span>
      {displayReason ? <span className="block truncate font-medium">{displayReason}</span> : null}
    </div>
  )
}

interface ScheduleBlockDialogProps {
  kind: ScheduleBlockKind
  date: string
  start: string
  end: string
  reason: string
  holdFields: ScheduleHoldFormFields
  pending: boolean
  canSubmit: boolean
  onStartChange: (value: string) => void
  onEndChange: (value: string) => void
  onReasonChange: (value: string) => void
  onHoldNameChange: (value: string) => void
  onHoldPhoneChange: (value: string) => void
  onHoldConvenioChange: (value: string) => void
  onClose: () => void
  onSubmit: () => void
}

export function ScheduleBlockDialog({
  kind,
  date,
  start,
  end,
  reason,
  holdFields,
  pending,
  canSubmit,
  onStartChange,
  onEndChange,
  onReasonChange,
  onHoldNameChange,
  onHoldPhoneChange,
  onHoldConvenioChange,
  onClose,
  onSubmit,
}: ScheduleBlockDialogProps) {
  const isHold = kind === 'hold'
  const timeRangeValid = scheduleBlockTimeRangeIsValid(start, end)

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-inverse-surface/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onPointerDown={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-t-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-2xl sm:rounded-2xl"
        onPointerDown={(ev) => ev.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="schedule-block-dialog-title"
      >
        <div className="flex items-start justify-between gap-2 border-b border-outline-variant/20 px-4 py-3">
          <div className="flex min-w-0 items-start gap-2.5">
            <span
              className={[
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                isHold
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'bg-red-500/12 text-red-700 dark:text-red-300',
              ].join(' ')}
            >
              {isHold ? <Bookmark className="h-4 w-4" aria-hidden /> : <Lock className="h-4 w-4" aria-hidden />}
            </span>
            <div className="min-w-0">
              <h3 id="schedule-block-dialog-title" className="text-sm font-bold text-on-surface sm:text-base">
                {isHold ? 'Pré-reservar horário' : 'Bloquear intervalo'}
              </h3>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-on-surface-variant">
                <CalendarDays className="inline h-3 w-3 shrink-0 text-primary" aria-hidden />
                <span>{formatBlockDateShort(date)}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-outline transition-colors hover:bg-surface-container-high hover:text-on-surface"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 px-4 py-3">
          <ScheduleBlockTimeRangePicker
            start={start}
            end={end}
            onStartChange={onStartChange}
            onEndChange={onEndChange}
          />

          {isHold ? (
            <div className="space-y-2 rounded-xl border border-outline-variant/25 bg-surface-container-low/50 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-outline">Contato (opcional)</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="block min-w-0">
                  <span className="text-[11px] font-medium text-on-surface">Nome</span>
                  <input
                    type="text"
                    value={holdFields.name}
                    onChange={(ev) => onHoldNameChange(ev.target.value)}
                    maxLength={120}
                    placeholder="Ex.: Maria Silva"
                    className={FIELD_CLASS}
                    autoComplete="name"
                  />
                </label>
                <label className="block min-w-0">
                  <span className="text-[11px] font-medium text-on-surface">Telefone</span>
                  <input
                    type="tel"
                    value={holdFields.phone}
                    onChange={(ev) => onHoldPhoneChange(ev.target.value)}
                    placeholder="(11) 99999-9999"
                    className={FIELD_CLASS}
                    autoComplete="tel"
                  />
                </label>
              </div>
              <label className="block">
                <span className="text-[11px] font-medium text-on-surface">Convênio</span>
                <input
                  type="text"
                  value={holdFields.convenio}
                  onChange={(ev) => onHoldConvenioChange(ev.target.value)}
                  maxLength={200}
                  placeholder="Ex.: Unimed, particular…"
                  className={FIELD_CLASS}
                />
              </label>
            </div>
          ) : null}

          <label className="block">
            <span className="text-[11px] font-medium text-on-surface">Observação (opcional)</span>
            <textarea
              value={reason}
              onChange={(ev) => onReasonChange(ev.target.value)}
              rows={2}
              maxLength={500}
              placeholder={
                isHold
                  ? 'Ex.: aguardando confirmação por WhatsApp'
                  : 'Ex.: reunião interna, manutenção…'
              }
              className={`${FIELD_CLASS} min-h-[4.5rem] resize-none`}
            />
          </label>
        </div>

        <div className="flex gap-2 border-t border-outline-variant/20 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            className="min-h-[42px] flex-1 cursor-pointer rounded-lg border border-outline-variant/40 px-3 py-2 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container-high"
            onClick={onClose}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={pending || !canSubmit || !timeRangeValid}
            className={[
              'inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-on-primary transition-opacity disabled:cursor-not-allowed disabled:opacity-50',
              isHold ? 'bg-amber-600 hover:opacity-95' : 'bg-primary hover:opacity-95',
            ].join(' ')}
            onClick={onSubmit}
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {isHold ? 'Confirmar pré-reserva' : 'Confirmar bloqueio'}
          </button>
        </div>
      </div>
    </div>
  )
}

export const EMPTY_HOLD_FIELDS: ScheduleHoldFormFields = {
  name: '',
  phone: '',
  convenio: '',
}

function DetailChip({
  icon,
  label,
  value,
}: {
  icon: ReactNode
  label: string
  value: string
}) {
  return (
    <div className="min-w-0 rounded-lg border border-outline-variant/25 bg-surface-container-high/60 px-2.5 py-2">
      <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-outline">
        {icon}
        {label}
      </p>
      <p className="mt-0.5 truncate text-sm font-medium text-on-surface">{value}</p>
    </div>
  )
}

export function ScheduleBlockDetailDialog({
  block,
  pending = false,
  onClose,
  onRemove,
  onConvertToBooking,
}: {
  block: ScheduleBlockDTO
  pending?: boolean
  onClose: () => void
  onRemove: () => void
  onConvertToBooking?: () => void
}) {
  const isHold = block.block_kind === 'hold'
  const hasContact =
    Boolean(block.hold_contact_name?.trim()) ||
    Boolean(block.hold_contact_phone) ||
    Boolean(block.hold_convenio?.trim()) ||
    Boolean(block.reason?.trim())

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-inverse-surface/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onPointerDown={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-t-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-2xl sm:rounded-2xl"
        onPointerDown={(ev) => ev.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="schedule-block-detail-title"
      >
        <div className="flex items-start justify-between gap-2 border-b border-outline-variant/20 px-4 py-3">
          <div className="flex min-w-0 items-start gap-2.5">
            <span
              className={[
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                isHold
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'bg-red-500/12 text-red-700 dark:text-red-300',
              ].join(' ')}
            >
              {isHold ? <Bookmark className="h-4 w-4" aria-hidden /> : <Lock className="h-4 w-4" aria-hidden />}
            </span>
            <div className="min-w-0">
              <h3 id="schedule-block-detail-title" className="text-sm font-bold text-on-surface sm:text-base">
                {isHold ? 'Pré-reserva' : 'Bloqueio'}
              </h3>
              <p className="mt-0.5 text-[11px] leading-snug text-on-surface-variant">
                {formatBlockDateShort(block.blocked_date)} · {block.start_time}–{block.end_time}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-outline transition-colors hover:bg-surface-container-high hover:text-on-surface"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2 px-4 py-3">
          {isHold && block.hold_contact_name?.trim() ? (
            <DetailChip
              icon={<UserRound className="h-3 w-3" aria-hidden />}
              label="Nome"
              value={block.hold_contact_name.trim()}
            />
          ) : null}

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {isHold && block.hold_contact_phone ? (
              <DetailChip
                icon={<Phone className="h-3 w-3" aria-hidden />}
                label="Telefone"
                value={formatHoldPhoneDisplay(block.hold_contact_phone)}
              />
            ) : null}

            {isHold && block.hold_convenio?.trim() ? (
              <DetailChip
                icon={<Bookmark className="h-3 w-3" aria-hidden />}
                label="Convênio"
                value={block.hold_convenio.trim()}
              />
            ) : null}
          </div>

          {block.reason?.trim() ? (
            <div className="rounded-lg border border-outline-variant/25 bg-surface-container-high/60 px-2.5 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-outline">Observação</p>
              <p className="mt-0.5 line-clamp-3 text-sm leading-snug text-on-surface">{block.reason.trim()}</p>
            </div>
          ) : null}

          {isHold && !hasContact ? (
            <p className="rounded-lg border border-dashed border-outline-variant/35 px-2.5 py-2 text-[11px] text-on-surface-variant">
              Nenhum contato informado.
            </p>
          ) : null}
        </div>

        <div className="space-y-2 border-t border-outline-variant/20 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {isHold && onConvertToBooking ? (
            <button
              type="button"
              disabled={pending}
              onClick={onConvertToBooking}
              className="inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-on-primary transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CalendarCheck className="h-4 w-4" aria-hidden />
              Transformar em agendamento
            </button>
          ) : null}
          <button
            type="button"
            disabled={pending}
            onClick={onRemove}
            className="inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-error/35 bg-error/10 px-3 py-2 text-sm font-semibold text-error transition-colors hover:bg-error/15 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" aria-hidden />}
            {isHold ? 'Remover pré-reserva' : 'Remover bloqueio'}
          </button>
        </div>
      </div>
    </div>
  )
}

const BLOCK_CTX_MENU_ITEM =
  'flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm font-medium text-on-surface transition-colors hover:bg-surface-container-high'

export function ScheduleBlockContextMenu({
  block,
  x,
  y,
  onClose,
  onOpenDetails,
  onConvertToBooking,
  onRemove,
}: {
  block: ScheduleBlockDTO
  x: number
  y: number
  onClose: () => void
  onOpenDetails: () => void
  onConvertToBooking?: () => void
  onRemove: () => void
}) {
  const isHold = block.block_kind === 'hold'
  const maxX = typeof window !== 'undefined' ? window.innerWidth - 240 : x
  const maxY = typeof window !== 'undefined' ? window.innerHeight - 180 : y

  return (
    <div className="fixed inset-0 z-[95]" onPointerDown={onClose}>
      <div
        className="absolute z-[96] min-w-[220px] overflow-hidden rounded-xl border border-outline-variant/40 bg-surface-container-lowest py-1 shadow-xl"
        style={{ left: Math.min(x, maxX), top: Math.min(y, maxY) }}
        onPointerDown={(ev) => ev.stopPropagation()}
        role="menu"
        aria-label={isHold ? 'Menu da pré-reserva' : 'Menu do bloqueio'}
      >
        <p className="border-b border-outline-variant/20 px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-outline">
          {isHold ? 'Pré-reserva' : 'Bloqueio'} · {block.start_time}–{block.end_time}
        </p>
        <button type="button" className={BLOCK_CTX_MENU_ITEM} onClick={onOpenDetails} role="menuitem">
          <Eye className="h-4 w-4 text-outline" aria-hidden />
          Ver detalhes
        </button>
        {isHold && onConvertToBooking ? (
          <button type="button" className={BLOCK_CTX_MENU_ITEM} onClick={onConvertToBooking} role="menuitem">
            <CalendarCheck className="h-4 w-4 text-primary" aria-hidden />
            Transformar em agendamento
          </button>
        ) : null}
        <button
          type="button"
          className={`${BLOCK_CTX_MENU_ITEM} text-error hover:bg-error/10`}
          onClick={onRemove}
          role="menuitem"
        >
          <Trash2 className="h-4 w-4" aria-hidden />
          {isHold ? 'Remover pré-reserva' : 'Remover bloqueio'}
        </button>
      </div>
    </div>
  )
}
