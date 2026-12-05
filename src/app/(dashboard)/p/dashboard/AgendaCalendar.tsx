'use client'

import { useState, useMemo, useEffect, useLayoutEffect, useRef, useTransition, useCallback } from 'react'
import type { MouseEvent as ReactMouseEvent, ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { coalescedRouterRefresh } from '@/lib/navigation/coalesced-router-refresh'
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  UserCircle2,
  LayoutGrid,
  CalendarRange,
  Clock3,
  Loader2,
  Ban,
  Bookmark,
  CalendarX,
  PlusCircle,
  CheckCircle2,
  Undo2,
  Info,
  Printer,
  UserCheck,
} from 'lucide-react'
import type { BookingRequest } from '@/lib/actions/booking-request'
import type { CheckoutReturnReminderOptions } from '@/lib/actions/return-reminders'
import { attendanceSessionUrl, patientWorkspaceUrlFromBooking } from '@/lib/patients/patient-workspace-url'
import {
  cancelCheckIn,
  checkIn,
  getAvailableSlots,
  getBookingRequestsInDateRange,
  markBookingDoneWithBilling,
  updateBookingRequestStatus,
} from '@/lib/actions/booking-request'
import { resolveManualBookingLocationId } from '@/lib/booking/manual-schedule-location'
import {
  agendaBufferForVisibleRange,
  agendaVisibleDateRange,
  isAgendaRangeCoveredByBuffer,
  type AgendaDateRange,
} from '@/lib/booking/agenda-visible-range'
import { sendBookingReminderAction } from '@/lib/actions/booking-reminder'
import {
  getConfirmationWhatsAppFailedIdsAction,
  resendBookingAcceptedWhatsAppAction,
} from '@/lib/actions/booking-confirmation-resend'
import { useAsyncAction } from '@/hooks/useAsyncAction'
import { BookingConfirmationWhatsAppAlert } from '@/components/dashboard/BookingConfirmationWhatsAppAlert'
import type { PublicSchedule } from '@/lib/actions/schedule'
import { deleteClosedDate } from '@/lib/actions/schedule'
import { CloseDayDialog, useCloseAgendaDay } from './agenda/CloseDayDialog'
import { toast } from '@/lib/toast'
import {
  createScheduleBlock,
  deleteScheduleBlock,
  getScheduleBlocksForDashboardDateRange,
  type ScheduleBlockDTO,
  type ScheduleBlockKind,
} from '@/lib/actions/schedule-blocks'
import { getScheduleOverridesForDashboardDateRange } from '@/lib/actions/schedule-overrides'
import {
  ClosedDayReasonChip,
  EMPTY_HOLD_FIELDS,
  HOLD_STRIPE,
  ScheduleBlockDetailDialog,
  ScheduleBlockDialog,
  ScheduleBlockContextMenu,
  ScheduleBlockHourChip,
  scheduleBlocksForSlot,
  slotHasHardBlock,
  slotHasHoldBlock,
  type ScheduleHoldFormFields,
} from './agenda/ScheduleBlockUI'
import { snapHmToQuarterHour } from './agenda/schedule-block-time'
import {
  AGENDA_GRID_SLOT_MINUTES,
  bookingTimeToSlot,
  buildVisibleSlots,
  findClosestSlotIndex,
  intervalTouchesSlot,
  isNowInSlot,
  minuteOffsetInSlot,
  scheduleBlockDialogDefaults,
  slotLabel,
  slotStartMinutes,
  slotToKey,
  type AgendaGridSlot,
} from './agenda/agenda-grid-slots'
import { AgendaCustomScheduleModal, type AgendaManualOpenPayload } from './agenda/AgendaCustomScheduleModal'
import { getOutsideHoursConfirmMessage } from '@/lib/booking/agenda-outside-hours-confirm'
import { AgendaQuickActionsFab } from './agenda/AgendaQuickActionsFab'
import { DaySheetPrint } from './agenda/DaySheetPrint'
import {
  isSelectableBookingDay,
  type ProfessionalRotationContext,
} from '@/lib/booking/selectable-booking-days'
import { dayPlaceLabelsForDate, type DayPlaceInfo, type DayPlaceLabel } from '@/lib/booking/day-place-label'
import {
  configuredWorkingRangesOnDate,
  locationIdsConfiguredOnDate,
} from '@/lib/booking/configured-unit-day'
import type { MinuteInterval } from '@/lib/booking/slot-generation'
import type { PublicProfessionalRotationEntry } from '@/lib/actions/professionals'
import { WalkInSessionLauncher } from '@/components/walk-in/WalkInSessionLauncher'
import type { ActiveSession } from '@/lib/actions/booking-request'
import type { ScheduleOverrideDTO } from '@/lib/actions/schedule-overrides'
import { useProfessionalFilter } from '@/app/(dashboard)/ProfessionalFilterContext'
import { useLinkedDelegationNav } from '@/app/(dashboard)/LinkedDelegationNavContext'
import {
  setProfessionalDefaultCalendarView,
  type CalendarDefaultView,
} from '@/lib/actions/professionals'
import { RescheduleBookingModal } from '@/components/RescheduleBookingModal'
import { FinalizeConsultationBillingModal } from '@/components/FinalizeConsultationBillingModal'
import { ConsultationPaymentModal } from '@/components/ConsultationPaymentModal'
import { BookingDetailDialog } from './agenda/BookingContextMenu'
import { BookingQuickReceiptModal } from './agenda/BookingQuickReceiptModal'
import { BookingPatientContactModal } from '@/components/dashboard/BookingPatientContactModal'
import { useAgendaNarrowLayout } from './agenda-touch-menu'
import {
  BOOKING_IN_SESSION_CHIP,
  BOOKING_IN_SESSION_DOT,
  BOOKING_IN_SESSION_LABEL,
  BOOKING_PAUSED_CHIP,
  BOOKING_PAUSED_DOT,
  BOOKING_PAUSED_LABEL,
  BOOKING_PRE_READY_CHIP,
  BOOKING_PRE_READY_DOT,
  BOOKING_PRE_READY_LABEL,
  BOOKING_WAITING_CHIP,
  BOOKING_WAITING_DOT,
  BOOKING_WAITING_LABEL,
  isBookingInSession,
  isBookingPaused,
  isBookingPreAttendanceReady,
  isBookingWaiting,
} from '@/lib/booking/booking-waiting-state'

const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
]
const DAY_ABBRS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
/** Altura de cada faixa de 30 min na grade semanal. */
const WEEK_GRID_SLOT_ROW_PX = 36
/** Altura de cada faixa de 30 min na visão do dia. */
const DAY_GRID_SLOT_ROW_PX = 34
/** Largura da coluna de rótulos de hora na grade semanal (`3rem`). */
const WEEK_GRID_TIME_COL_PX = 48

function clampScrollOffset(value: number, max: number): number {
  return Math.max(0, Math.min(value, max))
}

/** Centraliza a coluna de hoje (horizontal) e a linha “agora” (vertical) na grade semanal. */
function focusWeekGridScroll(
  container: HTMLDivElement,
  opts: {
    showNowLine: boolean
    todayColIndex: number
    allSlots: AgendaGridSlot[]
    currentHour: number
    currentMinute: number
    weekDates: string[]
    requestsByDate: Record<string, BookingRequest[]>
  },
) {
  const headerPx =
    container.querySelector<HTMLElement>('[data-week-grid-header]')?.offsetHeight ?? 52
  const viewportH = container.clientHeight
  const maxScrollTop = Math.max(0, container.scrollHeight - viewportH)
  const visibleH = Math.max(120, viewportH - headerPx)
  const nowMinutes = opts.currentHour * 60 + opts.currentMinute

  if (opts.showNowLine && opts.todayColIndex >= 0 && opts.allSlots.length > 0) {
    const slotIndex = findClosestSlotIndex(opts.allSlots, nowMinutes)
    if (slotIndex >= 0) {
      const slot = opts.allSlots[slotIndex]!
      const lineTop =
        slotIndex * WEEK_GRID_SLOT_ROW_PX +
        (minuteOffsetInSlot(slot, opts.currentHour, opts.currentMinute) / AGENDA_GRID_SLOT_MINUTES) *
          WEEK_GRID_SLOT_ROW_PX
      container.scrollTop = clampScrollOffset(lineTop - visibleH / 2, maxScrollTop)
    }

    const inner = container.firstElementChild
    if (inner instanceof HTMLElement && container.scrollWidth > container.clientWidth + 1) {
      const dayColW = (inner.scrollWidth - WEEK_GRID_TIME_COL_PX) / 7
      const colCenter = WEEK_GRID_TIME_COL_PX + opts.todayColIndex * dayColW + dayColW / 2
      const maxScrollLeft = Math.max(0, container.scrollWidth - container.clientWidth)
      container.scrollLeft = clampScrollOffset(colCenter - container.clientWidth / 2, maxScrollLeft)
    }
    return
  }

  const firstBooked = opts.weekDates
    .flatMap((date) => opts.requestsByDate[date] ?? [])
    .filter((r) => r.preferred_time && r.status !== 'cancelled')
    .map((r) => slotStartMinutes(bookingTimeToSlot(r.preferred_time!)))
    .sort((a, b) => a - b)[0]
  const gridStart = opts.allSlots[0] ? slotStartMinutes(opts.allSlots[0]) : 0
  const targetMinutes =
    firstBooked !== undefined ? Math.max(firstBooked - AGENDA_GRID_SLOT_MINUTES, gridStart) : gridStart
  const slotIndex = findClosestSlotIndex(opts.allSlots, targetMinutes)
  if (slotIndex >= 0) {
    const lineTop = slotIndex * WEEK_GRID_SLOT_ROW_PX
    container.scrollTop = clampScrollOffset(lineTop - visibleH / 4, maxScrollTop)
  }
}

/** Centraliza a linha “agora” na visão do dia. */
function focusDayGridScroll(
  container: HTMLDivElement,
  opts: { allSlots: AgendaGridSlot[]; currentHour: number; currentMinute: number },
) {
  if (opts.allSlots.length === 0) return
  const nowMinutes = opts.currentHour * 60 + opts.currentMinute
  const slotIndex = findClosestSlotIndex(opts.allSlots, nowMinutes)
  if (slotIndex < 0) return

  const slot = opts.allSlots[slotIndex]!
  const lineTop =
    slotIndex * DAY_GRID_SLOT_ROW_PX +
    (minuteOffsetInSlot(slot, opts.currentHour, opts.currentMinute) / AGENDA_GRID_SLOT_MINUTES) *
      DAY_GRID_SLOT_ROW_PX
  const viewportH = container.clientHeight
  const maxScrollTop = Math.max(0, container.scrollHeight - viewportH)
  container.scrollTop = clampScrollOffset(lineTop - viewportH / 2, maxScrollTop)
}

/** Listras diagonais vermelhas: dia marcado como fechado ou intervalo bloqueado */
const CLOSED_BLOCKED_STRIPE =
  '[background-image:repeating-linear-gradient(315deg,_rgba(220,38,38,0.2)_0,_rgba(220,38,38,0.2)_4px,_transparent_4px,_transparent_8px)] dark:[background-image:repeating-linear-gradient(315deg,_rgba(239,68,68,0.28)_0,_rgba(239,68,68,0.28)_4px,_transparent_4px,_transparent_8px)]'

/** Destaque azul: horário temporário (override de agenda por data). */
const TEMPORARY_OVERRIDE_HIGHLIGHT =
  'bg-sky-500/[0.07] ring-1 ring-inset ring-sky-500/30 dark:bg-sky-400/[0.1] dark:ring-sky-400/35'

/** Horário da grade da unidade (expediente configurado). */
const CONFIGURED_HOURS_HIGHLIGHT =
  'bg-primary/10 ring-1 ring-inset ring-primary/35'

const STATUS_CONFIG = {
  // Orange — clear "action needed" signal
  pending: {
    dot: 'bg-orange-500',
    chip: 'bg-orange-100 dark:bg-orange-900/40 text-orange-900 dark:text-orange-200 border-orange-300 dark:border-orange-600/60',
    label: 'Pendente',
  },
  contacted: {
    dot: 'bg-orange-500',
    chip: 'bg-orange-100 dark:bg-orange-900/40 text-orange-900 dark:text-orange-200 border-orange-300 dark:border-orange-600/60',
    label: 'Pendente',
  },
  // Solid teal/primary — confirmed appointment
  scheduled: {
    dot: 'bg-primary',
    chip: 'bg-primary text-on-primary border-primary/80 dark:bg-primary dark:text-on-primary dark:border-primary/60',
    label: 'Agendado',
  },
  // Muted grey — visually de-emphasised
  cancelled: {
    dot: 'bg-slate-400',
    chip: 'bg-slate-100 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-600/50 line-through opacity-70',
    label: 'Cancelado',
  },
  // Green — successfully completed
  done: {
    dot: 'bg-emerald-500',
    chip: 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-900 dark:text-emerald-200 border-emerald-300 dark:border-emerald-600/60',
    label: 'Concluído',
  },
  // Red — missed / no-show
  late: {
    dot: 'bg-red-500',
    chip: 'bg-red-100 dark:bg-red-900/40 text-red-900 dark:text-red-200 border-red-300 dark:border-red-600/60',
    label: 'Não Compareceu',
  },
} as const

function todayStr() {
  const d = new Date()
  return calendarDayKey(d)
}

function calendarDayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function isSameCalendarDay(isoDate: string, ref: Date): boolean {
  return isoDate.slice(0, 10) === calendarDayKey(ref)
}

/** Linha vermelha do horário atual (semana e dia). */
function NowTimeIndicator({
  topPx,
  className = '',
  left,
  width,
}: {
  topPx: number
  className?: string
  left?: string
  width?: string
}) {
  return (
    <div
      className={`pointer-events-none absolute z-50 ${className}`}
      style={{
        top: `${topPx}px`,
        ...(left !== undefined ? { left } : {}),
        ...(width !== undefined ? { width } : {}),
      }}
      aria-hidden
    >
      <div className="relative w-full">
        <div className="absolute -left-1.5 -top-[5px] h-2.5 w-2.5 rounded-full bg-[#ff453a] shadow-[0_0_8px_rgba(255,69,58,0.8)]" />
        <div className="h-[2px] w-full bg-[#ff453a] shadow-[0_0_8px_rgba(255,69,58,0.8)]" />
      </div>
    </div>
  )
}

/** Compara yyyy-mm-dd com hoje local; true se estritamente no passado. */
function isPastCalendarDay(isoDate: string): boolean {
  return isoDate.slice(0, 10) < todayStr()
}

/** yyyy-mm-dd → DD/MM/YYYY */
function brDateLabel(iso: string): string {
  const [y, m, d] = iso.split('-')
  if (!y || !m || !d) return iso
  return `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`
}

type AgendaCalendarClosedRow = PublicSchedule['closedDates'][number]

/** Linha aplicável ao contexto atual (filtro da agenda): fechamento do prof ou global ao negócio. */
function findApplicableClosedMenuRow(
  closedDates: AgendaCalendarClosedRow[],
  iso: string,
  selectedProfId: string | null,
): AgendaCalendarClosedRow | null {
  const d = iso.slice(0, 10)
  const rowsOnDay = closedDates.filter((r) => String(r.date).slice(0, 10) === d)
  if (!selectedProfId) {
    return rowsOnDay.find((r) => (r.professional_id ?? null) == null) ?? null
  }
  return (
    rowsOnDay.find((r) => r.professional_id === selectedProfId) ??
    rowsOnDay.find((r) => (r.professional_id ?? null) == null) ??
    null
  )
}

function hmToMinutes(hm: string): number {
  const [h, m] = hm.split(':').map(Number)
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0)
}

/** Slot de 30 min [start, start+30) overlaps a one-off schedule block */
function scheduleBlockTouchesSlot(block: ScheduleBlockDTO, isoDate: string, slot: AgendaGridSlot): boolean {
  const d = String(block.blocked_date).slice(0, 10)
  if (d !== isoDate.slice(0, 10)) return false
  return intervalTouchesSlot(hmToMinutes(block.start_time), hmToMinutes(block.end_time), slot)
}

/** Slot de 30 min overlaps a temporary schedule override segment */
function scheduleOverrideTouchesSlot(override: ScheduleOverrideDTO, isoDate: string, slot: AgendaGridSlot): boolean {
  const d = String(override.override_date).slice(0, 10)
  if (d !== isoDate.slice(0, 10)) return false
  const bs = hmToMinutes(override.start_time)
  const be = hmToMinutes(override.end_time)
  if (!intervalTouchesSlot(bs, be, slot)) return false
  if (override.break_start && override.break_end) {
    const bbs = hmToMinutes(override.break_start)
    const bbe = hmToMinutes(override.break_end)
    const workBefore = intervalTouchesSlot(bs, bbs, slot)
    const workAfter = intervalTouchesSlot(bbe, be, slot)
    return workBefore || workAfter
  }
  return true
}

/** Só lista bloqueios do profissional selecionado (nunca mistura escopos). */
function filterBlocksForProfessional(blocks: ScheduleBlockDTO[], selectedProfId: string | null): ScheduleBlockDTO[] {
  if (!selectedProfId) return []
  return blocks.filter((b) => b.professional_id === selectedProfId)
}

function filterOverridesForProfessional(
  overrides: ScheduleOverrideDTO[],
  selectedProfId: string | null,
): ScheduleOverrideDTO[] {
  if (!selectedProfId) return []
  return overrides.filter((o) => o.professional_id === selectedProfId)
}

function placeLabelsForCalendarDate(
  isoDate: string,
  overrides: ScheduleOverrideDTO[],
  locationsById: Record<string, DayPlaceInfo>,
  selectedProfId: string | null,
  rotationContext: Record<string, PublicProfessionalRotationEntry>,
  dayClosed: boolean,
  allowedLocationIds: string[] | null,
): DayPlaceLabel[] {
  const entry = selectedProfId ? rotationContext[selectedProfId] : undefined
  return dayPlaceLabelsForDate({
    isoDate,
    overrides,
    locationsById,
    scheduleRows: entry?.rows ?? [],
    anchorYmd: entry?.anchorYmd ?? null,
    dayClosed,
    allowedLocationIds,
  })
}

function configuredRangesForDate(
  isoDate: string,
  selectedProfId: string | null,
  rotationContext: Record<string, PublicProfessionalRotationEntry>,
  allowedLocationIds: string[] | null,
): MinuteInterval[] {
  const entry = selectedProfId ? rotationContext[selectedProfId] : undefined
  if (!entry) return []
  return configuredWorkingRangesOnDate({
    isoDate,
    scheduleRows: entry.rows,
    anchorYmd: entry.anchorYmd,
    locationIds: allowedLocationIds,
  })
}

function slotInConfiguredHours(ranges: MinuteInterval[], slot: AgendaGridSlot): boolean {
  return ranges.some((range) => intervalTouchesSlot(range.start, range.end, slot))
}

function DayPlaceChips({ labels, compact }: { labels: DayPlaceLabel[]; compact?: boolean }) {
  if (labels.length === 0) return null
  return (
    <>
      {labels.map((label) => (
        <span
          key={`${label.kind}:${label.locationId}`}
          title={label.title}
          className={[
            'block w-full min-w-0 truncate rounded border text-center font-semibold leading-tight',
            compact ? 'px-1 py-0.5 text-[9px]' : 'px-1.5 py-0.5 text-[10px]',
            label.kind === 'temporary'
              ? 'border-amber-400/80 bg-amber-100 text-amber-950 dark:border-amber-500/50 dark:bg-amber-950/55 dark:text-amber-100'
              : 'border-violet-400/70 bg-violet-50 text-violet-900 dark:border-violet-500/45 dark:bg-violet-950/45 dark:text-violet-100',
          ].join(' ')}
        >
          {label.text}
        </span>
      ))}
    </>
  )
}

// â”€â”€ Toolbar â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

interface ToolbarProps {
  title: ReactNode
  layout: 'week' | 'month' | 'day'
  onPrev: () => void
  onNext: () => void
  onToday: () => void
  onLayoutChange: (v: 'week' | 'month') => void
  isDay?: boolean
  onBackFromDay?: () => void
  onPrint?: () => void
}

function Toolbar({
  title,
  layout,
  onPrev,
  onNext,
  onToday,
  onLayoutChange,
  isDay,
  onBackFromDay,
  onPrint,
}: ToolbarProps) {
  return (
    <div className="shrink-0 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3 min-h-14 px-3 sm:px-4 py-2 sm:py-0 sm:h-14 border-b border-outline-variant/30 bg-surface-container-lowest dark:bg-surface-container-lowest">
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 min-w-0 flex-1">
        {isDay && onBackFromDay ? (
          <button
            onClick={onBackFromDay}
            className="flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-lg text-sm font-semibold text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
            Voltar
          </button>
        ) : (
          <>
            <button
              onClick={onToday}
              className="h-8 px-2.5 sm:px-3 rounded-lg border border-outline-variant/50 text-xs font-semibold text-on-surface hover:bg-surface-container transition-colors cursor-pointer shrink-0"
            >
              Hoje
            </button>
            <div className="flex items-center shrink-0">
              <button
                onClick={onPrev}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer"
                aria-label="Anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={onNext}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer"
                aria-label="Próximo"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </>
        )}
        <h2
          className={[
            'font-bold text-sm sm:text-base text-on-surface sm:ml-1 min-w-0 flex-1 basis-[10rem]',
            typeof title === 'string' ? 'truncate' : '',
          ].join(' ')}
        >
          {title}
        </h2>
      </div>

      {(onPrint || !isDay) && (
        <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto">
          {onPrint ? (
            <button
              type="button"
              onClick={onPrint}
              className="inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-outline-variant/50 px-2.5 text-xs font-semibold text-on-surface hover:bg-surface-container sm:flex-initial sm:px-3"
            >
              <Printer className="h-3.5 w-3.5 shrink-0" />
              Imprimir
            </button>
          ) : null}
          {!isDay && (
            <div className="flex w-full shrink-0 items-center rounded-lg bg-surface-container p-0.5 sm:w-auto">
              {(['week', 'month'] as const).map(v => (
                <button
                  key={v}
                  onClick={() => onLayoutChange(v)}
                  className={[
                    'flex flex-1 sm:flex-initial items-center justify-center gap-1.5 h-7 px-2.5 sm:px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer',
                    layout === v
                      ? 'bg-surface-container-lowest text-primary shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface',
                  ].join(' ')}
                >
                  {v === 'week' ? (
                    <><CalendarRange className="w-3.5 h-3.5 shrink-0" /> Semana</>
                  ) : (
                    <><LayoutGrid className="w-3.5 h-3.5 shrink-0" /> Mês</>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// â”€â”€ Appointment chips â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

// ── Appointment chips ─────────────────────────────────────────────────────────

function getBookingDisplayConfig(request: BookingRequest) {
  if (isBookingInSession(request)) {
    return {
      dot: BOOKING_IN_SESSION_DOT,
      chip: BOOKING_IN_SESSION_CHIP,
      label: BOOKING_IN_SESSION_LABEL,
    }
  }
  if (isBookingPreAttendanceReady(request)) {
    return {
      dot: BOOKING_PRE_READY_DOT,
      chip: BOOKING_PRE_READY_CHIP,
      label: BOOKING_PRE_READY_LABEL,
    }
  }
  if (isBookingPaused(request)) {
    return {
      dot: BOOKING_PAUSED_DOT,
      chip: BOOKING_PAUSED_CHIP,
      label: BOOKING_PAUSED_LABEL,
    }
  }
  if (isBookingWaiting(request)) {
    return {
      dot: BOOKING_WAITING_DOT,
      chip: BOOKING_WAITING_CHIP,
      label: BOOKING_WAITING_LABEL,
    }
  }
  return STATUS_CONFIG[request.status]
}

function AppointmentChip({
  request,
  onClick,
  onBookingContextMenu,
  agendaNarrow,
}: {
  request: BookingRequest
  onClick: () => void
  onBookingContextMenu?: (e: ReactMouseEvent) => void
  /** No mobile estreito, um toque abre o menu de ações (sem toque longo). */
  agendaNarrow?: boolean
}) {
  const waiting = isBookingWaiting(request)
  const inSession = isBookingInSession(request)
  const preReady = isBookingPreAttendanceReady(request)
  const paused = isBookingPaused(request) && !preReady
  const cfg = getBookingDisplayConfig(request)
  return (
    <button
      type="button"
      data-booking-chip
      onClick={(ev) => {
        ev.stopPropagation()
        onClick()
      }}
      onContextMenu={(e) => {
        if (!onBookingContextMenu) return
        e.preventDefault()
        onBookingContextMenu(e)
      }}
      className={`w-full min-w-0 overflow-hidden cursor-pointer touch-manipulation select-none text-left border rounded-lg px-1.5 py-1 flex flex-col gap-0.5 transition-all sm:px-2 hover:brightness-95 active:scale-[0.99] ${cfg.chip}`}
    >
      <div className="flex items-center gap-1.5 min-w-0">
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${cfg.dot}`} />
        {inSession ? (
          <span className="min-w-0 truncate max-sm:hidden text-[9px] font-bold uppercase tracking-wide text-secondary">
            {BOOKING_IN_SESSION_LABEL}
          </span>
        ) : preReady ? (
          <span className="min-w-0 truncate max-sm:hidden text-[9px] font-bold uppercase tracking-wide text-primary">
            {BOOKING_PRE_READY_LABEL}
          </span>
        ) : paused ? (
          <span className="min-w-0 truncate max-sm:hidden text-[9px] font-bold uppercase tracking-wide text-on-surface-variant">
            {BOOKING_PAUSED_LABEL}
          </span>
        ) : waiting ? (
          <span className="min-w-0 truncate max-sm:hidden text-[9px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-200">
            Aguardando
          </span>
        ) : request.status === 'done' || request.status === 'late' ? (
          <span className="min-w-0 truncate max-sm:hidden text-[9px] font-bold uppercase tracking-wide opacity-80">
            {cfg.label}
          </span>
        ) : null}
        {request.preferred_time && (
          <span className="shrink-0 text-[10px] font-bold tabular-nums leading-none opacity-80">
            {request.preferred_time.slice(0, 5)}
          </span>
        )}
      </div>
      <span className="line-clamp-2 break-words text-xs font-semibold leading-tight">
        {request.patient_name.split(' ').slice(0, 2).join(' ')}
      </span>
      {request.service_name && (
        <span className="text-[10px] opacity-70 truncate">{request.service_name}</span>
      )}
      <BookingConfirmationWhatsAppAlert
        failed={request.confirmation_whatsapp_failed}
        compact
      />
    </button>
  )
}

function DayAppointmentCard({
  request,
  onClick,
  onBookingContextMenu,
  agendaNarrow,
}: {
  request: BookingRequest
  onClick: () => void
  onBookingContextMenu?: (e: ReactMouseEvent) => void
  agendaNarrow?: boolean
}) {
  const waiting = isBookingWaiting(request)
  const inSession = isBookingInSession(request)
  const preReady = isBookingPreAttendanceReady(request)
  const paused = isBookingPaused(request) && !preReady
  const cfg = getBookingDisplayConfig(request)
  return (
    <button
      type="button"
      data-booking-chip
      onClick={(ev) => {
        ev.stopPropagation()
        onClick()
      }}
      onContextMenu={(e) => {
        if (!onBookingContextMenu) return
        e.preventDefault()
        onBookingContextMenu(e)
      }}
      className={`w-full cursor-pointer touch-manipulation select-none text-left flex items-start gap-3 rounded-xl border px-3 py-2.5 transition-all hover:brightness-95 ${cfg.chip}`}
    >
      <div className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${cfg.dot}`} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-sm">{request.patient_name}</span>
          {inSession ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-on-secondary">
              {BOOKING_IN_SESSION_LABEL}
            </span>
          ) : preReady ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-on-primary">
              {BOOKING_PRE_READY_LABEL}
            </span>
          ) : paused ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-surface-container-high px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">
              {BOOKING_PAUSED_LABEL}
            </span>
          ) : waiting ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white dark:bg-amber-500 dark:text-amber-950">
              <UserCheck className="h-3 w-3" aria-hidden />
              Aguardando
            </span>
          ) : null}
          {request.preferred_time && (
            <span className="text-xs inline-flex items-center gap-1 opacity-70">
              <Clock3 className="w-3 h-3" />
              {request.preferred_time.slice(0, 5)}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 mt-0.5 flex-wrap">
          {request.service_name && (
            <span className="text-xs opacity-70 flex items-center gap-1">
              
              {request.service_name}
            </span>
          )}
          {request.professional_name && (
            <span className="text-xs opacity-70 flex items-center gap-1">
              <UserCircle2 className="w-3 h-3 shrink-0" />
              {request.professional_name}
            </span>
          )}
        </div>
        <BookingConfirmationWhatsAppAlert
          failed={request.confirmation_whatsapp_failed}
          className="mt-1"
          compact
        />
      </div>
      <span className={`text-xs font-medium shrink-0 ${
        inSession
          ? 'font-bold text-secondary'
          : waiting
            ? 'font-bold text-amber-800 dark:text-amber-200'
            : 'opacity-80'
      }`}>
        {cfg.label}
      </span>
    </button>
  )
}

// â”€â”€ Day view content â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

interface DayContentProps {
  date: string
  requests: BookingRequest[]
  scheduleBlocks: ScheduleBlockDTO[]
  scheduleOverrides: ScheduleOverrideDTO[]
  locationsById: Record<string, DayPlaceInfo>
  professionalRotationContext: Record<string, PublicProfessionalRotationEntry>
  configuredLocationIds: string[] | null
  selectedProfId: string | null
  onNovaConsulta: (isoDate: string, preferredTime?: string | null) => void
  onNewConsultationFromBooking: (request: BookingRequest) => void
  onConvertHoldToBooking: (block: ScheduleBlockDTO) => void
  onDayMarkedClosed?: (isoDate: string) => void
  closedDateIsoSet: Set<string>
  /** Linhas de `business_closed_dates` (servidor envia todos os escopos; o menu usa o escopo atual). */
  closedDates: AgendaCalendarClosedRow[]
  showNotice: (message: string) => void
  confirmProceed: (message: string, onConfirm: () => void, confirmLabel?: string, danger?: boolean) => void
  onOpenDoneBilling: (request: BookingRequest) => void
  onOpenPaymentBilling: (request: BookingRequest) => void
  onPatchBooking: (id: string, patch: Partial<BookingRequest>) => void
}

function DayContent({
  date,
  requests,
  scheduleBlocks,
  scheduleOverrides,
  locationsById,
  professionalRotationContext,
  configuredLocationIds,
  selectedProfId,
  onNovaConsulta,
  onNewConsultationFromBooking,
  onConvertHoldToBooking,
  onDayMarkedClosed,
  closedDateIsoSet,
  closedDates,
  showNotice,
  confirmProceed,
  onOpenDoneBilling,
  onOpenPaymentBilling,
  onPatchBooking,
}: DayContentProps) {
  const router = useRouter()
  const [, startTransit] = useTransition()
  const [checkInPending, startCheckInTransit] = useTransition()
  const [blockPending, startBlockTransit] = useTransition()
  const { isPending: reminderPending, run: runReminderAction } = useAsyncAction()
  const { isPending: confirmationPending, run: runConfirmationAction } = useAsyncAction()
  const [pendingRequest, setPendingRequest] = useState<BookingRequest | null>(null)
  const [pendingTab, setPendingTab] = useState<'main' | 'reschedule'>('main')
  const [emptyCtx, setEmptyCtx] = useState<{ x: number; y: number; slot: AgendaGridSlot } | null>(null)
  const [blockCtx, setBlockCtx] = useState<{ x: number; y: number; block: ScheduleBlockDTO } | null>(null)
  const [detailBooking, setDetailBooking] = useState<BookingRequest | null>(null)
  const [patientDataRequest, setPatientDataRequest] = useState<BookingRequest | null>(null)
  const [patientDataMode, setPatientDataMode] = useState<'view' | 'edit'>('view')
  const [receiptRequest, setReceiptRequest] = useState<BookingRequest | null>(null)
  const [blockDialog, setBlockDialog] = useState<{ date: string; kind: ScheduleBlockKind } | null>(null)
  const [detailBlock, setDetailBlock] = useState<ScheduleBlockDTO | null>(null)
  const [blockStart, setBlockStart] = useState('08:00')
  const [blockEnd, setBlockEnd] = useState('09:00')
  const [blockReason, setBlockReason] = useState('')
  const [blockHoldFields, setBlockHoldFields] = useState<ScheduleHoldFormFields>(EMPTY_HOLD_FIELDS)
  const scrollRef = useRef<HTMLDivElement>(null)
  const [now, setNow] = useState(() => new Date())
  const closeDay = useCloseAgendaDay({
    selectedProfId,
    router,
    showNotice,
    onDayMarkedClosed,
  })

  const agendaNarrow = useAgendaNarrowLayout()

  const scopedBlocks = useMemo(
    () => filterBlocksForProfessional(scheduleBlocks, selectedProfId),
    [scheduleBlocks, selectedProfId],
  )

  const scopedOverrides = useMemo(
    () => filterOverridesForProfessional(scheduleOverrides, selectedProfId),
    [scheduleOverrides, selectedProfId],
  )

  const resetBlockForm = useCallback(() => {
    setBlockReason('')
    setBlockHoldFields(EMPTY_HOLD_FIELDS)
  }, [])

  const confirmRemoveScheduleBlock = useCallback(
    (block: ScheduleBlockDTO) => {
      const label = block.block_kind === 'hold' ? 'pré-reserva' : 'bloqueio'
      confirmProceed(
        `Remover esta ${label} (${block.start_time}–${block.end_time})?`,
        () => {
          startTransit(async () => {
            const fd = new FormData()
            fd.set('id', block.id)
            const res = await deleteScheduleBlock(fd)
            if ('error' in res && res.error) {
              showNotice(res.error)
              return
            }
            setDetailBlock(null)
            coalescedRouterRefresh(router)
          })
        },
        'Remover',
      )
    },
    [confirmProceed, router, showNotice],
  )

  const removeScheduleBlock = useCallback(
    (block: ScheduleBlockDTO) => {
      const label = block.block_kind === 'hold' ? 'pré-reserva' : 'bloqueio'
      confirmProceed(
        `Remover esta ${label} (${block.start_time}–${block.end_time})?`,
        () => {
          startTransit(async () => {
            const fd = new FormData()
            fd.set('id', block.id)
            const res = await deleteScheduleBlock(fd)
            if ('error' in res && res.error) {
              showNotice(res.error)
              return
            }
            coalescedRouterRefresh(router)
          })
        },
        'Remover',
      )
    },
    [confirmProceed, router, showNotice],
  )

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000)
    return () => window.clearInterval(id)
  }, [])

  const isToday = isSameCalendarDay(date, now)
  const currentHour = now.getHours()
  const currentMinute = now.getMinutes()
  const showNowLine = isToday

  useEffect(() => {
    if (!emptyCtx && !blockCtx) return
    const closeMenus = () => {
      setEmptyCtx(null)
      setBlockCtx(null)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMenus()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', closeMenus)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', closeMenus)
    }
  }, [emptyCtx, blockCtx])

  const active = requests
    .filter(r => r.status !== 'cancelled')
    .sort((a, b) => (a.preferred_time ?? '').localeCompare(b.preferred_time ?? ''))

  const bySlot = useMemo(() => {
    const map: Record<string, BookingRequest[]> = {}
    for (const r of active) {
      if (!r.preferred_time) continue
      const key = slotToKey(bookingTimeToSlot(r.preferred_time))
      if (!map[key]) map[key] = []
      map[key].push(r)
    }
    return map
  }, [active])

  const noTime = active.filter(r => !r.preferred_time)

  const allSlots = useMemo(() => {
    const minutes = active
      .filter(r => r.preferred_time)
      .map(r => slotStartMinutes(bookingTimeToSlot(r.preferred_time!)))
    return buildVisibleSlots(minutes)
  }, [active])

  const openBookingDetail = (req: BookingRequest) => {
    setDetailBooking(req)
  }

  const patchBookingInState = useCallback((id: string, patch: Partial<BookingRequest>) => {
    onPatchBooking(id, patch)
    setDetailBooking((prev) => (prev?.id === id ? { ...prev, ...patch } : prev))
    setPatientDataRequest((prev) => (prev?.id === id ? { ...prev, ...patch } : prev))
  }, [onPatchBooking])

  const handleCheckIn = (req: BookingRequest) => {
    startCheckInTransit(async () => {
      const res = await checkIn(req.id)
      if (res.error) {
        showNotice(res.error)
        return
      }
      const now = new Date().toISOString()
      patchBookingInState(req.id, { checked_in_at: now })
      showNotice(`Check-in registrado para ${req.patient_name}.`)
      coalescedRouterRefresh(router)
    })
  }

  const handleCancelCheckIn = (req: BookingRequest) => {
    startCheckInTransit(async () => {
      const res = await cancelCheckIn(req.id)
      if (res.error) {
        showNotice(res.error)
        return
      }
      patchBookingInState(req.id, { checked_in_at: null })
      showNotice(`Check-in cancelado para ${req.patient_name}.`)
      coalescedRouterRefresh(router)
    })
  }

  const handleStatusChange = (req: BookingRequest, status: BookingRequest['status']) => {
    if (status === 'done') {
      onOpenDoneBilling(req)
      setDetailBooking(null)
      return
    }
    startTransit(async () => {
      await updateBookingRequestStatus(req.id, status)
      coalescedRouterRefresh(router)
      setDetailBooking(null)
    })
  }

  const handleSendReminder = (request: BookingRequest) => {
    void runReminderAction(async () => {
      const res = await sendBookingReminderAction(request.id)
      if (res.error) showNotice(res.error)
      else showNotice(`Lembrete enviado para ${request.patient_name}.`)
      setDetailBooking(null)
    })
  }

  const handleResendConfirmation = (request: BookingRequest) => {
    void runConfirmationAction(async () => {
      const res = await resendBookingAcceptedWhatsAppAction(request.id)
      if (res.error) showNotice(res.error)
      else showNotice(`Confirmação reenviada para ${request.patient_name}.`)
      setDetailBooking(null)
      coalescedRouterRefresh(router)
    })
  }

  function submitScheduleBlock() {
    if (!blockDialog) return
    if (!selectedProfId) {
      showNotice(
        'Selecione um profissional no filtro da agenda antes de criar um bloqueio — os bloqueios são individuais por profissional.',
      )
      return
    }
    startBlockTransit(async () => {
      const fd = new FormData()
      fd.set('blocked_date', blockDialog.date)
      fd.set('start_time', blockStart)
      fd.set('end_time', blockEnd)
      fd.set('professional_id', selectedProfId)
      fd.set('block_kind', blockDialog.kind)
      fd.set('reason', blockReason.trim())
      if (blockDialog.kind === 'hold') {
        fd.set('hold_contact_name', blockHoldFields.name.trim())
        fd.set('hold_contact_phone', blockHoldFields.phone.trim())
        fd.set('hold_convenio', blockHoldFields.convenio.trim())
      }
      const res = await createScheduleBlock(fd)
      if ('error' in res) {
        showNotice(res.error)
        return
      }
      setBlockDialog(null)
      resetBlockForm()
      coalescedRouterRefresh(router)
    })
  }

  const emptyCtxTouchingBlocks = emptyCtx
    ? scopedBlocks.filter((b) => scheduleBlockTouchesSlot(b, date, emptyCtx.slot))
    : []
  const closedRowForMenu = findApplicableClosedMenuRow(closedDates, date, selectedProfId)
  const dayClosedReason = closedRowForMenu?.reason ?? null
  const dayPlaceLabels = placeLabelsForCalendarDate(
    date,
    scopedOverrides,
    locationsById,
    selectedProfId,
    professionalRotationContext,
    closedDateIsoSet.has(date),
    configuredLocationIds,
  )
  const dayConfiguredRanges = useMemo(
    () =>
      configuredRangesForDate(
        date,
        selectedProfId,
        professionalRotationContext,
        configuredLocationIds,
      ),
    [date, selectedProfId, professionalRotationContext, configuredLocationIds],
  )

  useLayoutEffect(() => {
    const container = scrollRef.current
    if (!container || !showNowLine) return

    const run = () => {
      focusDayGridScroll(container, { allSlots, currentHour, currentMinute })
    }

    run()
    const raf = requestAnimationFrame(run)
    const ro = new ResizeObserver(run)
    ro.observe(container)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [date, showNowLine, allSlots])

  return (
    <div className="flex flex-1 min-h-0 flex-col">
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto">
        {closedDateIsoSet.has(date) || dayPlaceLabels.length > 0 ? (
          <div className="sticky top-0 z-10 flex flex-col gap-1.5 border-b border-outline-variant/30 bg-surface-container-lowest/95 px-2 py-1.5 backdrop-blur-sm sm:px-3">
            {closedDateIsoSet.has(date) ? <ClosedDayReasonChip reason={dayClosedReason} /> : null}
            {dayPlaceLabels.length > 0 ? (
              <div className="flex max-w-md flex-col gap-1">
                <DayPlaceChips labels={dayPlaceLabels} />
              </div>
            ) : null}
          </div>
        ) : null}
        {allSlots.map((slot) => {
          const slotKey = slotToKey(slot)
          const slotReqs = bySlot[slotKey] ?? []
          const hasSlot = slotReqs.length > 0
          const slotBlocks = scheduleBlocksForSlot(scopedBlocks, date, slot, scheduleBlockTouchesSlot)
          const slotHardBlocked = slotHasHardBlock(scopedBlocks, date, slot, scheduleBlockTouchesSlot)
          const slotHoldBlocked = slotHasHoldBlock(scopedBlocks, date, slot, scheduleBlockTouchesSlot)
          const slotOverride = scopedOverrides.some((o) => scheduleOverrideTouchesSlot(o, date, slot))
          const dayClosed = closedDateIsoSet.has(date)
          const slotConfigured =
            !dayClosed &&
            !slotHardBlocked &&
            !slotHoldBlocked &&
            !slotOverride &&
            slotInConfiguredHours(dayConfiguredRanges, slot)
          const isNowSlot = showNowLine && isNowInSlot(slot, currentHour, currentMinute)
          return (
            <div
              key={slotKey}
              onContextMenu={(e) => {
                if ((e.target as HTMLElement).closest('[data-booking-chip], [data-schedule-block-chip]')) return
                e.preventDefault()
                setEmptyCtx({ x: e.clientX, y: e.clientY, slot })
              }}
              onClick={(e) => {
                if (!agendaNarrow) return
                if ((e.target as HTMLElement).closest('[data-booking-chip], [data-schedule-block-chip]')) return
                setEmptyCtx({ x: e.clientX, y: e.clientY, slot })
              }}
              className={[
                'relative flex border-b border-outline-variant/20 min-h-[34px]',
                slot.minute === 0 ? 'border-outline-variant/25' : 'border-outline-variant/10',
                agendaNarrow ? 'touch-manipulation select-none' : '',
                isNowSlot ? 'bg-primary/[0.04]' : hasSlot ? 'bg-surface-container-lowest' : 'bg-surface-container-low/20',
                dayClosed || slotHardBlocked ? CLOSED_BLOCKED_STRIPE : '',
                !dayClosed && slotHoldBlocked && !slotHardBlocked ? HOLD_STRIPE : '',
                slotOverride && !slotHardBlocked && !slotHoldBlocked ? TEMPORARY_OVERRIDE_HIGHLIGHT : '',
                slotConfigured ? CONFIGURED_HOURS_HIGHLIGHT : '',
              ].join(' ')}
            >
              <div className="flex w-14 sm:w-16 shrink-0 items-start justify-end border-r border-outline-variant/20 pr-2 sm:pr-3 pt-1.5">
                <span
                  className={`text-[10px] font-semibold tabular-nums ${
                    isNowSlot ? 'text-error' : hasSlot ? 'text-primary' : slot.minute === 0 ? 'text-outline' : 'text-outline/70'
                  }`}
                >
                  {slotLabel(slot)}
                </span>
              </div>
              <div
                className={`flex-1 min-w-0 self-stretch px-2 sm:px-3 py-1 space-y-1 ${hasSlot ? 'border-l-2 border-primary/30' : ''}`}
              >
                {slotReqs.map(req => (
                  <DayAppointmentCard
                    key={req.id}
                    request={req}
                    agendaNarrow={agendaNarrow}
                    onClick={() => openBookingDetail(req)}
                    onBookingContextMenu={() => openBookingDetail(req)}
                  />
                ))}
                {slotBlocks.map((block) => (
                  <ScheduleBlockHourChip
                    key={block.id}
                    block={block}
                    onClick={setDetailBlock}
                    onContextMenu={(b, ev) => setBlockCtx({ x: ev.clientX, y: ev.clientY, block: b })}
                  />
                ))}
              </div>
              {isNowSlot && (
                <NowTimeIndicator
                  className="left-14 right-0 sm:left-16"
                  topPx={(minuteOffsetInSlot(slot, currentHour, currentMinute) / AGENDA_GRID_SLOT_MINUTES) * DAY_GRID_SLOT_ROW_PX}
                />
              )}
            </div>
          )
        })}

        {noTime.length > 0 && (
          <div className="flex min-h-[68px] border-b border-outline-variant/20">
            <div className="flex w-14 sm:w-16 shrink-0 items-start justify-end border-r border-outline-variant/20 pr-2 sm:pr-3 pt-3">
              <span className="text-[10px] font-semibold text-outline">—</span>
            </div>
            <div className="flex-1 min-w-0 border-l-2 border-amber-400/40 px-2 sm:px-3 py-2 space-y-1.5">
              <p className="text-[10px] font-semibold text-on-surface-variant mb-1">Sem horário definido</p>
              {noTime.map(req => (
                <DayAppointmentCard
                  key={req.id}
                  request={req}
                  agendaNarrow={agendaNarrow}
                  onClick={() => openBookingDetail(req)}
                  onBookingContextMenu={() => openBookingDetail(req)}
                />
              ))}
            </div>
          </div>
        )}

        {active.length === 0 && (
          <div className="py-20 text-center text-sm text-on-surface-variant">
            Nenhum agendamento neste dia.
          </div>
        )}
      </div>

      {emptyCtx ? (
        <div className="fixed inset-0 z-[90]" onPointerDown={() => setEmptyCtx(null)}>
          <div
            className="absolute z-[91] min-w-[220px] overflow-hidden rounded-xl border border-outline-variant/40 bg-surface-container-lowest py-1 shadow-xl"
            style={{ left: Math.min(emptyCtx.x, typeof window !== 'undefined' ? window.innerWidth - 230 : emptyCtx.x), top: Math.min(emptyCtx.y, typeof window !== 'undefined' ? window.innerHeight - 200 : emptyCtx.y) }}
            onPointerDown={(ev) => ev.stopPropagation()}
          >
            <button
              type="button"
              disabled={!selectedProfId}
              title={
                selectedProfId
                  ? undefined
                  : 'Selecione um profissional na agenda — o bloqueio é individual.'
              }
              className={[
                'flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium',
                selectedProfId
                  ? 'cursor-pointer text-on-surface hover:bg-surface-container-high'
                  : 'cursor-not-allowed text-outline opacity-50',
              ].join(' ')}
              onClick={() => {
                if (!selectedProfId) return
                const { start, end } = scheduleBlockDialogDefaults(emptyCtx.slot)
                setBlockStart(start)
                setBlockEnd(end)
                resetBlockForm()
                setBlockDialog({ date, kind: 'block' })
                setEmptyCtx(null)
              }}
            >
              <Ban className="h-4 w-4 text-outline" /> Bloquear intervalo nesta hora
            </button>
            <button
              type="button"
              disabled={!selectedProfId}
              title={
                selectedProfId
                  ? undefined
                  : 'Selecione um profissional na agenda — a pré-reserva é individual.'
              }
              className={[
                'flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium',
                selectedProfId
                  ? 'cursor-pointer text-on-surface hover:bg-surface-container-high'
                  : 'cursor-not-allowed text-outline opacity-50',
              ].join(' ')}
              onClick={() => {
                if (!selectedProfId) return
                const { start, end } = scheduleBlockDialogDefaults(emptyCtx.slot)
                setBlockStart(start)
                setBlockEnd(end)
                resetBlockForm()
                setBlockDialog({ date, kind: 'hold' })
                setEmptyCtx(null)
              }}
            >
              <Bookmark className="h-4 w-4 text-amber-600 dark:text-amber-400" /> Pré-reservar horário
            </button>
            <button
              type="button"
              disabled={!selectedProfId || isPastCalendarDay(date)}
              title={
                isPastCalendarDay(date)
                  ? 'Não é possível fechar datas que já passaram.'
                  : !selectedProfId
                    ? 'Selecione um profissional na agenda — o bloqueio de dia é apenas da agenda dele.'
                    : undefined
              }
              className={[
                'flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium',
                selectedProfId && !isPastCalendarDay(date)
                  ? 'cursor-pointer text-on-surface hover:bg-surface-container-high'
                  : 'cursor-not-allowed text-outline opacity-50',
              ].join(' ')}
              onClick={() => {
                if (!selectedProfId || isPastCalendarDay(date)) return
                setEmptyCtx(null)
                closeDay.open(date)
              }}
            >
              <CalendarX className="h-4 w-4 text-outline" /> Fechar agenda neste dia
            </button>
            {closedRowForMenu?.id ? (
              <button
                type="button"
                className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm font-medium text-on-surface hover:bg-surface-container-high"
                onClick={() => {
                  confirmProceed(
                    `Reabrir a agenda em ${brDateLabel(date)}? O dia voltará a aceitar horários conforme a configuração da grade.`,
                    () => {
                      setEmptyCtx(null)
                      startTransit(async () => {
                        const fd = new FormData()
                        fd.set('id', closedRowForMenu!.id)
                        const res = await deleteClosedDate(fd)
                        if ('error' in res) {
                          toast.error(res.error)
                          return
                        }
                        coalescedRouterRefresh(router)
                      })
                    },
                    'Reabrir agenda',
                  )
                }}
              >
                <Undo2 className="h-4 w-4 text-outline" /> Reabrir agenda neste dia
              </button>
            ) : null}
            {!closedDateIsoSet.has(date) && emptyCtxTouchingBlocks.length > 0 ? (
              <button
                type="button"
                className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm font-medium text-on-surface hover:bg-surface-container-high"
                onClick={() => {
                  const n = emptyCtxTouchingBlocks.length
                  const msg =
                    n === 1
                      ? `Remover o bloqueio ou pré-reserva que cobre este horário (${slotLabel(emptyCtx.slot)})?`
                      : `Remover ${n} bloqueios ou pré-reservas que cobrem esta hora?`
                  confirmProceed(msg, () => {
                    setEmptyCtx(null)
                    startTransit(async () => {
                      for (const block of emptyCtxTouchingBlocks) {
                        const fd = new FormData()
                        fd.set('id', block.id)
                        const res = await deleteScheduleBlock(fd)
                        if ('error' in res && res.error) {
                          showNotice(res.error)
                          return
                        }
                      }
                      coalescedRouterRefresh(router)
                    })
                  }, 'Remover')
                }}
              >
                <Undo2 className="h-4 w-4 text-outline" /> Remover bloqueio ou pré-reserva
              </button>
            ) : null}
            <button
              type="button"
              className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm font-medium text-on-surface hover:bg-surface-container-high"
              onClick={() => {
                setEmptyCtx(null)
                onNovaConsulta(date, slotLabel(emptyCtx.slot))
              }}
            >
              <PlusCircle className="h-4 w-4 text-outline" /> Nova consulta neste dia
            </button>
          </div>
        </div>
      ) : null}

      {detailBooking ? (
        <BookingDetailDialog
          request={detailBooking}
          onClose={() => setDetailBooking(null)}
          onOpenSession={(request) => router.push(attendanceSessionUrl(request.id))}
          onOpenPaymentBilling={onOpenPaymentBilling}
          onPendingMain={(request) => {
            setPendingTab('main')
            setPendingRequest(request)
            setDetailBooking(null)
          }}
          onReschedule={(request) => {
            setPendingTab('reschedule')
            setPendingRequest(request)
            setDetailBooking(null)
          }}
          onNewConsultation={(request) => {
            onNewConsultationFromBooking(request)
            setDetailBooking(null)
          }}
          onViewData={(request) => {
            setPatientDataMode('view')
            setPatientDataRequest(request)
          }}
          onOpenPatientHistory={(request) => {
            router.push(patientWorkspaceUrlFromBooking(request))
            setDetailBooking(null)
          }}
          onOpenReceipt={(request) => {
            setReceiptRequest(request)
            setDetailBooking(null)
          }}
          onEditContact={(request) => {
            setPatientDataMode('edit')
            setPatientDataRequest(request)
          }}
          onStatusChange={handleStatusChange}
          onSendReminder={handleSendReminder}
          onResendConfirmation={handleResendConfirmation}
          onCheckIn={handleCheckIn}
          onCancelCheckIn={handleCancelCheckIn}
          checkInPending={checkInPending}
          reminderPending={reminderPending}
          confirmationPending={confirmationPending}
          confirmProceed={confirmProceed}
        />
      ) : null}

      {patientDataRequest ? (
        <BookingPatientContactModal
          request={patientDataRequest}
          initialMode={patientDataMode}
          onClose={() => setPatientDataRequest(null)}
          onSaved={(patch) => patchBookingInState(patientDataRequest.id, patch)}
        />
      ) : null}

      {receiptRequest ? (
        <BookingQuickReceiptModal
          request={receiptRequest}
          onClose={() => setReceiptRequest(null)}
        />
      ) : null}

      {blockCtx ? (
        <ScheduleBlockContextMenu
          block={blockCtx.block}
          x={blockCtx.x}
          y={blockCtx.y}
          onClose={() => setBlockCtx(null)}
          onOpenDetails={() => {
            setDetailBlock(blockCtx.block)
            setBlockCtx(null)
          }}
          onConvertToBooking={
            blockCtx.block.block_kind === 'hold'
              ? () => {
                  onConvertHoldToBooking(blockCtx.block)
                  setBlockCtx(null)
                }
              : undefined
          }
          onRemove={() => {
            confirmRemoveScheduleBlock(blockCtx.block)
            setBlockCtx(null)
          }}
        />
      ) : null}

      {detailBlock ? (
        <ScheduleBlockDetailDialog
          block={detailBlock}
          onClose={() => setDetailBlock(null)}
          onRemove={() => confirmRemoveScheduleBlock(detailBlock)}
          onConvertToBooking={
            detailBlock.block_kind === 'hold'
              ? () => {
                  onConvertHoldToBooking(detailBlock)
                  setDetailBlock(null)
                }
              : undefined
          }
        />
      ) : null}

      {blockDialog ? (
        <ScheduleBlockDialog
          kind={blockDialog.kind}
          date={blockDialog.date}
          start={blockStart}
          end={blockEnd}
          reason={blockReason}
          holdFields={blockHoldFields}
          pending={blockPending}
          canSubmit={!!selectedProfId}
          onStartChange={setBlockStart}
          onEndChange={setBlockEnd}
          onReasonChange={setBlockReason}
          onHoldNameChange={(value) => setBlockHoldFields((prev) => ({ ...prev, name: value }))}
          onHoldPhoneChange={(value) => setBlockHoldFields((prev) => ({ ...prev, phone: value }))}
          onHoldConvenioChange={(value) => setBlockHoldFields((prev) => ({ ...prev, convenio: value }))}
          onClose={() => {
            setBlockDialog(null)
            resetBlockForm()
          }}
          onSubmit={submitScheduleBlock}
        />
      ) : null}

      {closeDay.date ? (
        <CloseDayDialog
          date={closeDay.date}
          reason={closeDay.reason}
          pending={closeDay.pending}
          canSubmit={closeDay.canSubmit}
          onReasonChange={closeDay.setReason}
          onClose={closeDay.close}
          onSubmit={closeDay.submit}
        />
      ) : null}

      {pendingRequest && (
        <RescheduleBookingModal
          request={pendingRequest}
          mode={
            pendingTab === 'reschedule'
              ? pendingRequest.status === 'pending' || pendingRequest.status === 'contacted'
                ? 'reschedule'
                : 'reschedule-only'
              : pendingRequest.status === 'pending' || pendingRequest.status === 'contacted'
                ? 'accept'
                : 'reschedule-only'
          }
          onClose={() => setPendingRequest(null)}
          onAccepted={() => {}}
          onRescheduled={(id, d, time) => {
            patchBookingInState(id, { preferred_date: d, preferred_time: time, status: 'scheduled' })
            coalescedRouterRefresh(router)
          }}
        />
      )}
    </div>
  )
}

// â”€â”€ Week view content â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

interface WeekContentProps {
  weekOffset: number
  requestsByDate: Record<string, BookingRequest[]>
  onSelectDate: (date: string) => void
  scheduleBlocks: ScheduleBlockDTO[]
  scheduleOverrides: ScheduleOverrideDTO[]
  locationsById: Record<string, DayPlaceInfo>
  professionalRotationContext: Record<string, PublicProfessionalRotationEntry>
  configuredLocationIds: string[] | null
  selectedProfId: string | null
  onNovaConsulta: (isoDate: string, preferredTime?: string | null) => void
  onNewConsultationFromBooking: (request: BookingRequest) => void
  onConvertHoldToBooking: (block: ScheduleBlockDTO) => void
  onDayMarkedClosed?: (isoDate: string) => void
  closedDateIsoSet: Set<string>
  closedDates: AgendaCalendarClosedRow[]
  showNotice: (message: string) => void
  confirmProceed: (message: string, onConfirm: () => void, confirmLabel?: string, danger?: boolean) => void
  onOpenDoneBilling: (request: BookingRequest) => void
  onOpenPaymentBilling: (request: BookingRequest) => void
  onPatchBooking: (id: string, patch: Partial<BookingRequest>) => void
}

function WeekContent({
  weekOffset,
  requestsByDate,
  onSelectDate,
  scheduleBlocks,
  scheduleOverrides,
  locationsById,
  professionalRotationContext,
  configuredLocationIds,
  selectedProfId,
  onNovaConsulta,
  onNewConsultationFromBooking,
  onConvertHoldToBooking,
  onDayMarkedClosed,
  closedDateIsoSet,
  closedDates,
  showNotice,
  confirmProceed,
  onOpenDoneBilling,
  onOpenPaymentBilling,
  onPatchBooking,
}: WeekContentProps) {
  const router = useRouter()
  const [, startTransit] = useTransition()
  const [checkInPending, startCheckInTransit] = useTransition()
  const [blockPending, startBlockTransit] = useTransition()
  const { isPending: reminderPending, run: runReminderAction } = useAsyncAction()
  const { isPending: confirmationPending, run: runConfirmationAction } = useAsyncAction()
  const [now, setNow] = useState(() => new Date())
  const [pendingRequest, setPendingRequest] = useState<BookingRequest | null>(null)
  const [pendingTab, setPendingTab] = useState<'main' | 'reschedule'>('main')
  const [localStatus, setLocalStatus] = useState<Record<string, BookingRequest['status']>>({})
  const [emptyCtx, setEmptyCtx] = useState<{ x: number; y: number; date: string; slot: AgendaGridSlot } | null>(null)
  const [blockCtx, setBlockCtx] = useState<{ x: number; y: number; block: ScheduleBlockDTO } | null>(null)
  const [detailBooking, setDetailBooking] = useState<BookingRequest | null>(null)
  const [patientDataRequest, setPatientDataRequest] = useState<BookingRequest | null>(null)
  const [patientDataMode, setPatientDataMode] = useState<'view' | 'edit'>('view')
  const [receiptRequest, setReceiptRequest] = useState<BookingRequest | null>(null)
  const [blockDialog, setBlockDialog] = useState<{ date: string; kind: ScheduleBlockKind } | null>(null)
  const [detailBlock, setDetailBlock] = useState<ScheduleBlockDTO | null>(null)
  const [blockStart, setBlockStart] = useState('08:00')
  const [blockEnd, setBlockEnd] = useState('09:00')
  const [blockReason, setBlockReason] = useState('')
  const [blockHoldFields, setBlockHoldFields] = useState<ScheduleHoldFormFields>(EMPTY_HOLD_FIELDS)
  const scrollRef = useRef<HTMLDivElement>(null)
  const [dayHeaderCtx, setDayHeaderCtx] = useState<{ x: number; y: number; date: string } | null>(null)
  const closeDay = useCloseAgendaDay({
    selectedProfId,
    router,
    showNotice,
    onDayMarkedClosed,
  })

  const agendaNarrow = useAgendaNarrowLayout()

  const scopedBlocks = useMemo(
    () => filterBlocksForProfessional(scheduleBlocks, selectedProfId),
    [scheduleBlocks, selectedProfId],
  )

  const resetBlockForm = useCallback(() => {
    setBlockReason('')
    setBlockHoldFields(EMPTY_HOLD_FIELDS)
  }, [])

  const confirmRemoveScheduleBlock = useCallback(
    (block: ScheduleBlockDTO) => {
      const label = block.block_kind === 'hold' ? 'pré-reserva' : 'bloqueio'
      confirmProceed(
        `Remover esta ${label} (${block.start_time}–${block.end_time})?`,
        () => {
          startTransit(async () => {
            const fd = new FormData()
            fd.set('id', block.id)
            const res = await deleteScheduleBlock(fd)
            if ('error' in res && res.error) {
              showNotice(res.error)
              return
            }
            setDetailBlock(null)
            coalescedRouterRefresh(router)
          })
        },
        'Remover',
      )
    },
    [confirmProceed, router, showNotice],
  )

  const removeScheduleBlock = useCallback(
    (block: ScheduleBlockDTO) => {
      const label = block.block_kind === 'hold' ? 'pré-reserva' : 'bloqueio'
      confirmProceed(
        `Remover esta ${label} (${block.start_time}–${block.end_time})?`,
        () => {
          startTransit(async () => {
            const fd = new FormData()
            fd.set('id', block.id)
            const res = await deleteScheduleBlock(fd)
            if ('error' in res && res.error) {
              showNotice(res.error)
              return
            }
            coalescedRouterRefresh(router)
          })
        },
        'Remover',
      )
    },
    [confirmProceed, router, showNotice],
  )

  const scopedOverrides = useMemo(
    () => filterOverridesForProfessional(scheduleOverrides, selectedProfId),
    [scheduleOverrides, selectedProfId],
  )

  useEffect(() => {
    if (!emptyCtx && !dayHeaderCtx && !blockCtx) return
    const closeMenus = () => {
      setEmptyCtx(null)
      setDayHeaderCtx(null)
      setBlockCtx(null)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMenus()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', closeMenus)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', closeMenus)
    }
  }, [emptyCtx, dayHeaderCtx, blockCtx])

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000)
    return () => window.clearInterval(id)
  }, [])

  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

  const weekDates = useMemo(() => {
    const base = new Date()
    const dow = base.getDay()
    const sunday = new Date(base)
    sunday.setDate(base.getDate() - dow + weekOffset * 7)
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(sunday)
      d.setDate(sunday.getDate() + i)
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    })
  }, [weekOffset])

  const allSlots = useMemo(() => {
    const minutes: number[] = []
    for (const date of weekDates) {
      for (const r of requestsByDate[date] ?? []) {
        if (r.preferred_time && r.status !== 'cancelled') {
          minutes.push(slotStartMinutes(bookingTimeToSlot(r.preferred_time)))
        }
      }
    }
    return buildVisibleSlots(minutes)
  }, [weekDates, requestsByDate])

  /** Pré-índice date → slotKey → bookings (evita filter O(n) por célula 48×7). */
  const bookingsByDateSlot = useMemo(() => {
    const map: Record<string, Record<string, BookingRequest[]>> = {}
    for (const date of weekDates) {
      const bySlot: Record<string, BookingRequest[]> = {}
      for (const r of requestsByDate[date] ?? []) {
        if (r.status === 'cancelled' || !r.preferred_time) continue
        const key = slotToKey(bookingTimeToSlot(r.preferred_time))
        if (!bySlot[key]) bySlot[key] = []
        bySlot[key].push(r)
      }
      for (const key of Object.keys(bySlot)) {
        bySlot[key].sort((a, b) =>
          (a.preferred_time ?? '').localeCompare(b.preferred_time ?? ''),
        )
      }
      map[date] = bySlot
    }
    return map
  }, [weekDates, requestsByDate])

  const currentHour = now.getHours()
  const currentMinute = now.getMinutes()
  const showCurrentTimeLine = weekDates.includes(today)
  const todayColIndex = weekDates.indexOf(today)

  const openBookingDetail = (req: BookingRequest) => {
    setDetailBooking(req)
  }

  const chipClick = openBookingDetail

  const patchBookingInState = useCallback((id: string, patch: Partial<BookingRequest>) => {
    onPatchBooking(id, patch)
    setDetailBooking((prev) => (prev?.id === id ? { ...prev, ...patch } : prev))
    setPatientDataRequest((prev) => (prev?.id === id ? { ...prev, ...patch } : prev))
  }, [onPatchBooking])

  const handleCheckIn = (req: BookingRequest) => {
    startCheckInTransit(async () => {
      const res = await checkIn(req.id)
      if (res.error) {
        showNotice(res.error)
        return
      }
      const now = new Date().toISOString()
      patchBookingInState(req.id, { checked_in_at: now })
      showNotice(`Check-in registrado para ${req.patient_name}.`)
      coalescedRouterRefresh(router)
    })
  }

  const handleCancelCheckIn = (req: BookingRequest) => {
    startCheckInTransit(async () => {
      const res = await cancelCheckIn(req.id)
      if (res.error) {
        showNotice(res.error)
        return
      }
      patchBookingInState(req.id, { checked_in_at: null })
      showNotice(`Check-in cancelado para ${req.patient_name}.`)
      coalescedRouterRefresh(router)
    })
  }

  const handleStatusChange = (req: BookingRequest, status: BookingRequest['status']) => {
    if (status === 'done') {
      onOpenDoneBilling(req)
      setDetailBooking(null)
      return
    }
    startTransit(async () => {
      await updateBookingRequestStatus(req.id, status)
      coalescedRouterRefresh(router)
      setDetailBooking(null)
      setLocalStatus((prev) => ({ ...prev, [req.id]: status }))
    })
  }

  const handleSendReminder = (request: BookingRequest) => {
    void runReminderAction(async () => {
      const res = await sendBookingReminderAction(request.id)
      if (res.error) showNotice(res.error)
      else showNotice(`Lembrete enviado para ${request.patient_name}.`)
      setDetailBooking(null)
    })
  }

  const handleResendConfirmation = (request: BookingRequest) => {
    void runConfirmationAction(async () => {
      const res = await resendBookingAcceptedWhatsAppAction(request.id)
      if (res.error) showNotice(res.error)
      else showNotice(`Confirmação reenviada para ${request.patient_name}.`)
      setDetailBooking(null)
      coalescedRouterRefresh(router)
    })
  }

  function submitScheduleBlockWeek() {
    if (!blockDialog) return
    if (!selectedProfId) {
      showNotice(
        'Selecione um profissional no filtro da agenda antes de criar um bloqueio — os bloqueios são individuais por profissional.',
      )
      return
    }
    startBlockTransit(async () => {
      const fd = new FormData()
      fd.set('blocked_date', blockDialog.date)
      fd.set('start_time', blockStart)
      fd.set('end_time', blockEnd)
      fd.set('professional_id', selectedProfId)
      fd.set('block_kind', blockDialog.kind)
      fd.set('reason', blockReason.trim())
      if (blockDialog.kind === 'hold') {
        fd.set('hold_contact_name', blockHoldFields.name.trim())
        fd.set('hold_contact_phone', blockHoldFields.phone.trim())
        fd.set('hold_convenio', blockHoldFields.convenio.trim())
      }
      const res = await createScheduleBlock(fd)
      if ('error' in res) {
        showNotice(res.error)
        return
      }
      setBlockDialog(null)
      resetBlockForm()
      coalescedRouterRefresh(router)
    })
  }

  useLayoutEffect(() => {
    const container = scrollRef.current
    if (!container) return

    const run = () => {
      focusWeekGridScroll(container, {
        showNowLine: showCurrentTimeLine,
        todayColIndex,
        allSlots,
        currentHour,
        currentMinute,
        weekDates,
        requestsByDate,
      })
    }

    run()
    const raf = requestAnimationFrame(run)

    if (!showCurrentTimeLine) {
      return () => cancelAnimationFrame(raf)
    }

    const ro = new ResizeObserver(run)
    ro.observe(container)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [weekOffset, showCurrentTimeLine, todayColIndex, allSlots, weekDates, requestsByDate])

  const weekEmptyTouchingBlocks = emptyCtx
    ? scopedBlocks.filter((b) => scheduleBlockTouchesSlot(b, emptyCtx.date, emptyCtx.slot))
    : []

  return (
    <>
      {/* Scroll vertical + horizontal em telas estreitas (grade semanal larga mínima) */}
      <div ref={scrollRef} className="flex-1 min-h-0 min-w-0 overflow-auto">
        <div className="min-w-[max(100%,40rem)]">
        {/* Sticky day header row */}
        <div
          data-week-grid-header
          className="sticky top-0 z-30 grid grid-cols-[3rem_repeat(7,minmax(0,1fr))] border-b border-outline-variant/30 bg-surface-container-lowest dark:bg-surface-container-lowest"
        >
          <div className="sticky left-0 z-[50] border-r border-outline-variant/20 bg-surface-container-low/60 dark:bg-surface-container-low/60 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.06)] dark:shadow-[2px_0_6px_-2px_rgba(0,0,0,0.25)]" />
          {weekDates.map((date) => {
            const dow = new Date(date + 'T00:00:00').getDay()
            const isToday = date === today
            const isWeekend = dow === 0 || dow === 6
            const dd = date.split('-')[2]
            const dayReqs = (requestsByDate[date] ?? []).filter((r) => r.status !== 'cancelled')
            const nScheduled = dayReqs.filter((r) => r.status === 'scheduled').length
            const nDone = dayReqs.filter((r) => r.status === 'done').length
            const nPending = dayReqs.filter(
              (r) => r.status === 'pending' || r.status === 'contacted',
            ).length
            const nLate = dayReqs.filter((r) => r.status === 'late').length
            const dayClosedHeader = closedDateIsoSet.has(date)
            const dayClosedHeaderReason =
              findApplicableClosedMenuRow(closedDates, date, selectedProfId)?.reason ?? null
            const dayPlaceLabels = placeLabelsForCalendarDate(
              date,
              scopedOverrides,
              locationsById,
              selectedProfId,
              professionalRotationContext,
              dayClosedHeader,
              configuredLocationIds,
            )
            return (
              <button
                key={date}
                type="button"
                onClick={(e) => {
                  if (agendaNarrow) {
                    setDayHeaderCtx({ x: e.clientX, y: e.clientY, date })
                    return
                  }
                  onSelectDate(date)
                }}
                onContextMenu={(e) => {
                  e.preventDefault()
                  setDayHeaderCtx({ x: e.clientX, y: e.clientY, date })
                }}
                className={[
                  'flex flex-col items-center py-2.5 cursor-pointer touch-manipulation select-none border-r border-outline-variant/20 last:border-r-0 transition-colors group',
                  isToday ? 'bg-primary/[0.06] hover:bg-primary/[0.09]' : 'hover:bg-surface-container/50',
                  dayClosedHeader ? CLOSED_BLOCKED_STRIPE : '',
                ].join(' ')}
              >
                <span
                  className={`order-1 text-[10px] font-semibold uppercase tracking-wider mb-1 ${isWeekend ? 'text-on-surface-variant' : 'text-outline'}`}
                >
                  {DAY_ABBRS[dow]}
                </span>
                <span
                  className={[
                    'order-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold transition-colors',
                    isToday ? 'bg-primary text-on-primary shadow-sm' : 'text-on-surface group-hover:bg-surface-container',
                  ].join(' ')}
                >
                  {dd}
                </span>
                {dayReqs.length > 0 ? (
                  <div className="order-3 mt-1 flex max-w-full flex-wrap items-center justify-center gap-0.5 px-0.5">
                    {nScheduled > 0 ? (
                      <span
                        title={`${nScheduled} agendado${nScheduled !== 1 ? 's' : ''}`}
                        className="inline-flex items-center gap-0.5 rounded-full bg-primary/15 px-1.5 py-0.5 text-[9px] font-bold tabular-nums text-primary"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden />
                        {nScheduled}
                      </span>
                    ) : null}
                    {nDone > 0 ? (
                      <span
                        title={`${nDone} concluído${nDone !== 1 ? 's' : ''}`}
                        className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold tabular-nums text-emerald-700 dark:text-emerald-300"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
                        {nDone}
                      </span>
                    ) : null}
                    {nPending > 0 ? (
                      <span
                        title={`${nPending} pendente${nPending !== 1 ? 's' : ''}`}
                        className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold tabular-nums text-amber-700 dark:text-amber-300"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden />
                        {nPending}
                      </span>
                    ) : null}
                    {nLate > 0 ? (
                      <span
                        title={`${nLate} não compareceu`}
                        className="inline-flex items-center gap-0.5 rounded-full bg-red-500/15 px-1.5 py-0.5 text-[9px] font-bold tabular-nums text-red-700 dark:text-red-300"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-red-500" aria-hidden />
                        {nLate}
                      </span>
                    ) : null}
                  </div>
                ) : null}
                {dayClosedHeader ? (
                  <span className="order-4 mt-0.5 max-w-full px-0.5">
                    <ClosedDayReasonChip reason={dayClosedHeaderReason} compact />
                  </span>
                ) : null}
                {dayPlaceLabels.length > 0 ? (
                  <span className="order-5 mt-0.5 flex w-full min-w-0 flex-col gap-0.5 px-1">
                    <DayPlaceChips labels={dayPlaceLabels} compact />
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>

        {allSlots.map((slot) => {
          const slotKey = slotToKey(slot)
          const isNowSlot = showCurrentTimeLine && isNowInSlot(slot, currentHour, currentMinute)
          const isFirstWeekSlot = Boolean(allSlots[0] && slotToKey(allSlots[0]) === slotKey)
          return (
            <div
              key={slotKey}
              className={[
                'relative grid grid-cols-[3rem_repeat(7,minmax(0,1fr))] border-b min-h-[36px]',
                slot.minute === 0 ? 'border-outline-variant/25' : 'border-outline-variant/10',
              ].join(' ')}
            >
              <div className="sticky left-0 flex items-start justify-end border-r border-outline-variant/20 bg-surface-container-low/60 dark:bg-surface-container-low/60 pr-2 pt-1 z-20 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.06)] dark:shadow-[2px_0_6px_-2px_rgba(0,0,0,0.25)]">
                <span
                  className={`text-[10px] font-medium tabular-nums ${slot.minute === 0 ? 'text-outline' : 'text-outline/70'}`}
                >
                  {slotLabel(slot)}
                </span>
              </div>

              {weekDates.map((date) => {
                const dow = new Date(date + 'T00:00:00').getDay()
                const isToday = date === today
                const isWeekend = dow === 0 || dow === 6
                const bookings = (bookingsByDateSlot[date]?.[slotKey] ?? []).map((r) =>
                  localStatus[r.id] ? { ...r, status: localStatus[r.id] } : r,
                )
                const slotBlocks = scheduleBlocksForSlot(scopedBlocks, date, slot, scheduleBlockTouchesSlot)
                const slotHardBlocked = slotHasHardBlock(scopedBlocks, date, slot, scheduleBlockTouchesSlot)
                const slotHoldBlocked = slotHasHoldBlock(scopedBlocks, date, slot, scheduleBlockTouchesSlot)
                const slotOverride = scopedOverrides.some((o) => scheduleOverrideTouchesSlot(o, date, slot))
                const dayConfiguredRanges = configuredRangesForDate(
                  date,
                  selectedProfId,
                  professionalRotationContext,
                  configuredLocationIds,
                )
                const slotConfigured =
                  !closedDateIsoSet.has(date) &&
                  !slotHardBlocked &&
                  !slotHoldBlocked &&
                  !slotOverride &&
                  slotInConfiguredHours(dayConfiguredRanges, slot)
                const dayClosedSlot = closedDateIsoSet.has(date)
                const closedSlotReason = dayClosedSlot
                  ? findApplicableClosedMenuRow(closedDates, date, selectedProfId)?.reason ?? null
                  : null
                return (
                  <div
                    key={date}
                    onContextMenu={(ev) => {
                      if ((ev.target as HTMLElement).closest('[data-booking-chip], [data-schedule-block-chip]')) return
                      ev.preventDefault()
                      setEmptyCtx({ x: ev.clientX, y: ev.clientY, date, slot })
                    }}
                    onClick={(ev) => {
                      if (!agendaNarrow) return
                      if ((ev.target as HTMLElement).closest('[data-booking-chip], [data-schedule-block-chip]')) return
                      setEmptyCtx({ x: ev.clientX, y: ev.clientY, date, slot })
                    }}
                    className={[
                      'min-w-0 border-r border-outline-variant/15 last:border-r-0 px-1 py-1 flex flex-col gap-0.5 sm:px-1.5',
                      agendaNarrow ? 'touch-manipulation select-none' : '',
                      isToday ? 'bg-primary/[0.04]' : isWeekend ? 'bg-surface-container-low/40' : '',
                      dayClosedSlot || slotHardBlocked ? CLOSED_BLOCKED_STRIPE : '',
                      !dayClosedSlot && slotHoldBlocked && !slotHardBlocked ? HOLD_STRIPE : '',
                      slotOverride && !slotHardBlocked && !slotHoldBlocked ? TEMPORARY_OVERRIDE_HIGHLIGHT : '',
                      slotConfigured ? CONFIGURED_HOURS_HIGHLIGHT : '',
                    ].join(' ')}
                  >
                    {dayClosedSlot && isFirstWeekSlot ? (
                      <ClosedDayReasonChip reason={closedSlotReason} />
                    ) : null}
                    {bookings.map((req) => (
                      <AppointmentChip
                        key={req.id}
                        request={req}
                        agendaNarrow={agendaNarrow}
                        onClick={() => chipClick(req)}
                        onBookingContextMenu={() => chipClick(req)}
                      />
                    ))}
                    {slotBlocks.map((block) => (
                      <ScheduleBlockHourChip
                        key={block.id}
                        block={block}
                        onClick={setDetailBlock}
                        onContextMenu={(b, ev) => setBlockCtx({ x: ev.clientX, y: ev.clientY, block: b })}
                      />
                    ))}
                  </div>
                )
              })}

              {isNowSlot && todayColIndex >= 0 && (
                <NowTimeIndicator
                  topPx={(minuteOffsetInSlot(slot, currentHour, currentMinute) / AGENDA_GRID_SLOT_MINUTES) * WEEK_GRID_SLOT_ROW_PX}
                  left={`calc(3rem + (100% - 3rem) / 7 * ${todayColIndex})`}
                  width={`calc((100% - 3rem) / 7)`}
                />
              )}
            </div>
          )
        })}
        </div>
      </div>

      {dayHeaderCtx ? (
        <div className="fixed inset-0 z-[90]" onPointerDown={() => setDayHeaderCtx(null)}>
          <div
            className="absolute z-[91] min-w-[220px] overflow-hidden rounded-xl border border-outline-variant/40 bg-surface-container-lowest py-1 shadow-xl"
            style={{
              left: Math.min(dayHeaderCtx.x, typeof window !== 'undefined' ? window.innerWidth - 230 : dayHeaderCtx.x),
              top: Math.min(dayHeaderCtx.y, typeof window !== 'undefined' ? window.innerHeight - 200 : dayHeaderCtx.y),
            }}
            onPointerDown={(ev) => ev.stopPropagation()}
          >
            {agendaNarrow ? (
              <button
                type="button"
                className="flex w-full cursor-pointer items-center gap-2 border-b border-outline-variant/30 px-3 py-2 text-left text-sm font-semibold text-on-surface hover:bg-surface-container-high"
                onClick={() => {
                  const d = dayHeaderCtx.date
                  setDayHeaderCtx(null)
                  onSelectDate(d)
                }}
              >
                <CalendarDays className="h-4 w-4 text-primary" aria-hidden /> Ver agenda deste dia
              </button>
            ) : null}
            <button
              type="button"
              disabled={!selectedProfId || isPastCalendarDay(dayHeaderCtx.date)}
              title={
                isPastCalendarDay(dayHeaderCtx.date)
                  ? 'Não é possível fechar datas que já passaram.'
                  : !selectedProfId
                    ? 'Selecione um profissional na agenda — o bloqueio de dia é apenas da agenda dele.'
                    : undefined
              }
              className={[
                'flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium',
                selectedProfId && !isPastCalendarDay(dayHeaderCtx.date)
                  ? 'cursor-pointer text-on-surface hover:bg-surface-container-high'
                  : 'cursor-not-allowed text-outline opacity-50',
              ].join(' ')}
              onClick={() => {
                if (!selectedProfId || isPastCalendarDay(dayHeaderCtx.date)) return
                const targetDate = dayHeaderCtx.date
                setDayHeaderCtx(null)
                closeDay.open(targetDate)
              }}
            >
              <CalendarX className="h-4 w-4 text-outline" aria-hidden /> Fechar agenda neste dia
            </button>
            {dayHeaderCtx &&
            findApplicableClosedMenuRow(closedDates, dayHeaderCtx.date, selectedProfId)?.id ? (
              <button
                type="button"
                className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm font-medium text-on-surface hover:bg-surface-container-high"
                onClick={() => {
                  const targetDate = dayHeaderCtx.date
                  const row = findApplicableClosedMenuRow(closedDates, targetDate, selectedProfId)
                  if (!row?.id) return
                  confirmProceed(
                    `Reabrir a agenda em ${brDateLabel(targetDate)}? O dia voltará a aceitar horários conforme a configuração da grade.`,
                    () => {
                      setDayHeaderCtx(null)
                      startTransit(async () => {
                        const fd = new FormData()
                        fd.set('id', row.id)
                        const res = await deleteClosedDate(fd)
                        if ('error' in res) {
                          toast.error(res.error)
                          return
                        }
                        coalescedRouterRefresh(router)
                      })
                    },
                    'Reabrir agenda',
                  )
                }}
              >
                <Undo2 className="h-4 w-4 text-outline" aria-hidden /> Reabrir agenda neste dia
              </button>
            ) : null}
            <button
              type="button"
              className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm font-medium text-on-surface hover:bg-surface-container-high"
              onClick={() => {
                const d = dayHeaderCtx.date
                setDayHeaderCtx(null)
                onNovaConsulta(d)
              }}
            >
              <PlusCircle className="h-4 w-4 text-outline" aria-hidden /> Nova consulta neste dia
            </button>
          </div>
        </div>
      ) : null}

      {emptyCtx ? (
        <div className="fixed inset-0 z-[90]" onPointerDown={() => setEmptyCtx(null)}>
          <div
            className="absolute z-[91] min-w-[220px] overflow-hidden rounded-xl border border-outline-variant/40 bg-surface-container-lowest py-1 shadow-xl"
            style={{ left: Math.min(emptyCtx.x, typeof window !== 'undefined' ? window.innerWidth - 230 : emptyCtx.x), top: Math.min(emptyCtx.y, typeof window !== 'undefined' ? window.innerHeight - 200 : emptyCtx.y) }}
            onPointerDown={(ev) => ev.stopPropagation()}
          >
            <button
              type="button"
              className="flex w-full cursor-pointer items-center gap-2 border-b border-outline-variant/30 px-3 py-2 text-left text-sm font-semibold text-on-surface hover:bg-surface-container-high"
              onClick={() => {
                const d = emptyCtx.date
                setEmptyCtx(null)
                onSelectDate(d)
              }}
            >
              <CalendarDays className="h-4 w-4 shrink-0 text-primary" aria-hidden /> Ver agenda deste dia
            </button>
            <button
              type="button"
              disabled={!selectedProfId}
              title={
                selectedProfId
                  ? undefined
                  : 'Selecione um profissional na agenda — o bloqueio é individual.'
              }
              className={[
                'flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium',
                selectedProfId
                  ? 'cursor-pointer text-on-surface hover:bg-surface-container-high'
                  : 'cursor-not-allowed text-outline opacity-50',
              ].join(' ')}
              onClick={() => {
                if (!selectedProfId) return
                const { start, end } = scheduleBlockDialogDefaults(emptyCtx.slot)
                setBlockStart(start)
                setBlockEnd(end)
                resetBlockForm()
                setBlockDialog({ date: emptyCtx.date, kind: 'block' })
                setEmptyCtx(null)
              }}
            >
              <Ban className="h-4 w-4 text-outline" /> Bloquear intervalo nesta hora
            </button>
            <button
              type="button"
              disabled={!selectedProfId}
              title={
                selectedProfId
                  ? undefined
                  : 'Selecione um profissional na agenda — a pré-reserva é individual.'
              }
              className={[
                'flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium',
                selectedProfId
                  ? 'cursor-pointer text-on-surface hover:bg-surface-container-high'
                  : 'cursor-not-allowed text-outline opacity-50',
              ].join(' ')}
              onClick={() => {
                if (!selectedProfId) return
                const { start, end } = scheduleBlockDialogDefaults(emptyCtx.slot)
                setBlockStart(start)
                setBlockEnd(end)
                resetBlockForm()
                setBlockDialog({ date: emptyCtx.date, kind: 'hold' })
                setEmptyCtx(null)
              }}
            >
              <Bookmark className="h-4 w-4 text-amber-600 dark:text-amber-400" /> Pré-reservar horário
            </button>
            <button
              type="button"
              disabled={!selectedProfId || isPastCalendarDay(emptyCtx.date)}
              title={
                isPastCalendarDay(emptyCtx.date)
                  ? 'Não é possível fechar datas que já passaram.'
                  : !selectedProfId
                    ? 'Selecione um profissional na agenda — o bloqueio de dia é apenas da agenda dele.'
                    : undefined
              }
              className={[
                'flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium',
                selectedProfId && !isPastCalendarDay(emptyCtx.date)
                  ? 'cursor-pointer text-on-surface hover:bg-surface-container-high'
                  : 'cursor-not-allowed text-outline opacity-50',
              ].join(' ')}
              onClick={() => {
                if (!selectedProfId || isPastCalendarDay(emptyCtx.date)) return
                const targetDate = emptyCtx.date
                setEmptyCtx(null)
                closeDay.open(targetDate)
              }}
            >
              <CalendarX className="h-4 w-4 text-outline" /> Fechar agenda neste dia
            </button>
            {findApplicableClosedMenuRow(closedDates, emptyCtx.date, selectedProfId)?.id ? (
              <button
                type="button"
                className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm font-medium text-on-surface hover:bg-surface-container-high"
                onClick={() => {
                  const row = findApplicableClosedMenuRow(closedDates, emptyCtx.date, selectedProfId)
                  if (!row?.id) return
                  confirmProceed(
                    `Reabrir a agenda em ${brDateLabel(emptyCtx.date)}?`,
                    () => {
                      setEmptyCtx(null)
                      startTransit(async () => {
                        const fd = new FormData()
                        fd.set('id', row.id)
                        const res = await deleteClosedDate(fd)
                        if ('error' in res) {
                          toast.error(res.error)
                          return
                        }
                        coalescedRouterRefresh(router)
                      })
                    },
                    'Reabrir agenda',
                  )
                }}
              >
                <Undo2 className="h-4 w-4 text-outline" /> Reabrir agenda neste dia
              </button>
            ) : null}
            {!closedDateIsoSet.has(emptyCtx.date) && weekEmptyTouchingBlocks.length > 0 ? (
              <button
                type="button"
                className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm font-medium text-on-surface hover:bg-surface-container-high"
                onClick={() => {
                  const n = weekEmptyTouchingBlocks.length
                  const msg =
                    n === 1
                      ? `Remover o bloqueio ou pré-reserva que cobre este horário (${slotLabel(emptyCtx.slot)})?`
                      : `Remover ${n} bloqueios ou pré-reservas que cobrem esta hora?`
                  confirmProceed(msg, () => {
                    setEmptyCtx(null)
                    startTransit(async () => {
                      for (const block of weekEmptyTouchingBlocks) {
                        const fd = new FormData()
                        fd.set('id', block.id)
                        const res = await deleteScheduleBlock(fd)
                        if ('error' in res && res.error) {
                          showNotice(res.error)
                          return
                        }
                      }
                      coalescedRouterRefresh(router)
                    })
                  }, 'Remover')
                }}
              >
                <Undo2 className="h-4 w-4 text-outline" /> Remover bloqueio ou pré-reserva
              </button>
            ) : null}
            <button
              type="button"
              className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm font-medium text-on-surface hover:bg-surface-container-high"
              onClick={() => {
                setEmptyCtx(null)
                onNovaConsulta(emptyCtx.date, slotLabel(emptyCtx.slot))
              }}
            >
              <PlusCircle className="h-4 w-4 text-outline" /> Nova consulta neste dia
            </button>
          </div>
        </div>
      ) : null}

      {detailBooking ? (
        <BookingDetailDialog
          request={detailBooking}
          onClose={() => setDetailBooking(null)}
          onOpenSession={(request) => router.push(attendanceSessionUrl(request.id))}
          onOpenPaymentBilling={onOpenPaymentBilling}
          onPendingMain={(request) => {
            setPendingTab('main')
            setPendingRequest(request)
            setDetailBooking(null)
          }}
          onReschedule={(request) => {
            setPendingTab('reschedule')
            setPendingRequest(request)
            setDetailBooking(null)
          }}
          onNewConsultation={(request) => {
            onNewConsultationFromBooking(request)
            setDetailBooking(null)
          }}
          onViewData={(request) => {
            setPatientDataMode('view')
            setPatientDataRequest(request)
          }}
          onOpenPatientHistory={(request) => {
            router.push(patientWorkspaceUrlFromBooking(request))
            setDetailBooking(null)
          }}
          onOpenReceipt={(request) => {
            setReceiptRequest(request)
            setDetailBooking(null)
          }}
          onEditContact={(request) => {
            setPatientDataMode('edit')
            setPatientDataRequest(request)
          }}
          onStatusChange={handleStatusChange}
          onSendReminder={handleSendReminder}
          onResendConfirmation={handleResendConfirmation}
          onCheckIn={handleCheckIn}
          onCancelCheckIn={handleCancelCheckIn}
          checkInPending={checkInPending}
          reminderPending={reminderPending}
          confirmationPending={confirmationPending}
          confirmProceed={confirmProceed}
        />
      ) : null}

      {patientDataRequest ? (
        <BookingPatientContactModal
          request={patientDataRequest}
          initialMode={patientDataMode}
          onClose={() => setPatientDataRequest(null)}
          onSaved={(patch) => patchBookingInState(patientDataRequest.id, patch)}
        />
      ) : null}

      {receiptRequest ? (
        <BookingQuickReceiptModal
          request={receiptRequest}
          onClose={() => setReceiptRequest(null)}
        />
      ) : null}

      {blockCtx ? (
        <ScheduleBlockContextMenu
          block={blockCtx.block}
          x={blockCtx.x}
          y={blockCtx.y}
          onClose={() => setBlockCtx(null)}
          onOpenDetails={() => {
            setDetailBlock(blockCtx.block)
            setBlockCtx(null)
          }}
          onConvertToBooking={
            blockCtx.block.block_kind === 'hold'
              ? () => {
                  onConvertHoldToBooking(blockCtx.block)
                  setBlockCtx(null)
                }
              : undefined
          }
          onRemove={() => {
            confirmRemoveScheduleBlock(blockCtx.block)
            setBlockCtx(null)
          }}
        />
      ) : null}

      {detailBlock ? (
        <ScheduleBlockDetailDialog
          block={detailBlock}
          onClose={() => setDetailBlock(null)}
          onRemove={() => confirmRemoveScheduleBlock(detailBlock)}
          onConvertToBooking={
            detailBlock.block_kind === 'hold'
              ? () => {
                  onConvertHoldToBooking(detailBlock)
                  setDetailBlock(null)
                }
              : undefined
          }
        />
      ) : null}

      {blockDialog ? (
        <ScheduleBlockDialog
          kind={blockDialog.kind}
          date={blockDialog.date}
          start={blockStart}
          end={blockEnd}
          reason={blockReason}
          holdFields={blockHoldFields}
          pending={blockPending}
          canSubmit={!!selectedProfId}
          onStartChange={setBlockStart}
          onEndChange={setBlockEnd}
          onReasonChange={setBlockReason}
          onHoldNameChange={(value) => setBlockHoldFields((prev) => ({ ...prev, name: value }))}
          onHoldPhoneChange={(value) => setBlockHoldFields((prev) => ({ ...prev, phone: value }))}
          onHoldConvenioChange={(value) => setBlockHoldFields((prev) => ({ ...prev, convenio: value }))}
          onClose={() => {
            setBlockDialog(null)
            resetBlockForm()
          }}
          onSubmit={submitScheduleBlockWeek}
        />
      ) : null}

      {closeDay.date ? (
        <CloseDayDialog
          date={closeDay.date}
          reason={closeDay.reason}
          pending={closeDay.pending}
          canSubmit={closeDay.canSubmit}
          onReasonChange={closeDay.setReason}
          onClose={closeDay.close}
          onSubmit={closeDay.submit}
        />
      ) : null}

      {pendingRequest && (
        <RescheduleBookingModal
          request={pendingRequest}
          mode={
            pendingTab === 'reschedule'
              ? pendingRequest.status === 'pending' || pendingRequest.status === 'contacted'
                ? 'reschedule'
                : 'reschedule-only'
              : pendingRequest.status === 'pending' || pendingRequest.status === 'contacted'
                ? 'accept'
                : 'reschedule-only'
          }
          onClose={() => setPendingRequest(null)}
          onAccepted={(id) => setLocalStatus(prev => ({ ...prev, [id]: 'scheduled' }))}
          onRescheduled={(id, date, time) => {
            setLocalStatus(prev => ({ ...prev, [id]: 'scheduled' }))
            patchBookingInState(id, { preferred_date: date, preferred_time: time, status: 'scheduled' })
            coalescedRouterRefresh(router)
          }}
        />
      )}
    </>
  )
}

// â”€â”€ Month view content â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

interface MonthContentProps {
  year: number
  month: number
  requestsByDate: Record<string, BookingRequest[]>
  onSelectDate: (date: string) => void
  onNovaConsulta: (isoDate: string, preferredTime?: string | null) => void
  onDayMarkedClosed?: (isoDate: string) => void
  closedDateIsoSet: Set<string>
  scheduleOverrides: ScheduleOverrideDTO[]
  locationsById: Record<string, DayPlaceInfo>
  configuredLocationIds: string[] | null
  selectedProfId: string | null
  closedDates: AgendaCalendarClosedRow[]
  showNotice: (message: string) => void
  confirmProceed: (message: string, onConfirm: () => void, confirmLabel?: string, danger?: boolean) => void
  businessClosedWeekdays: number[]
  professionalClosedWeekdays: Record<string, number[]>
  professionalRotationContext: Record<string, PublicProfessionalRotationEntry>
}

function MonthContent({
  year,
  month,
  requestsByDate,
  onSelectDate,
  onNovaConsulta,
  onDayMarkedClosed,
  closedDateIsoSet,
  scheduleOverrides,
  locationsById,
  configuredLocationIds,
  selectedProfId,
  closedDates,
  showNotice,
  confirmProceed,
  businessClosedWeekdays,
  professionalClosedWeekdays,
  professionalRotationContext,
}: MonthContentProps) {
  const router = useRouter()
  const [, startTransit] = useTransition()
  const [monthDayCtx, setMonthDayCtx] = useState<{ x: number; y: number; date: string } | null>(null)
  const today = todayStr()
  const closeDay = useCloseAgendaDay({
    selectedProfId,
    router,
    showNotice,
    onDayMarkedClosed,
  })

  const agendaNarrow = useAgendaNarrowLayout()

  const scopedOverrides = useMemo(
    () => filterOverridesForProfessional(scheduleOverrides, selectedProfId),
    [scheduleOverrides, selectedProfId],
  )

  useEffect(() => {
    if (!monthDayCtx) return
    const close = () => setMonthDayCtx(null)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', close)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', close)
    }
  }, [monthDayCtx])

  const calendarCells = useMemo(() => {
    const firstDayOfWeek = new Date(year, month, 1).getDay()
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const cells: Array<{ date: string | null; day: number | null }> = []
    for (let i = 0; i < firstDayOfWeek; i++) cells.push({ date: null, day: null })
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(month + 1).padStart(2, '0')
      const dd = String(d).padStart(2, '0')
      cells.push({ date: `${year}-${mm}-${dd}`, day: d })
    }
    const remainder = cells.length % 7
    if (remainder !== 0) {
      for (let i = 0; i < 7 - remainder; i++) cells.push({ date: null, day: null })
    }
    return cells
  }, [year, month])

  const openOnlineDateSet = useMemo(() => {
    if (!selectedProfId) return null

    if (configuredLocationIds) {
      const rotationEntry = professionalRotationContext[selectedProfId]
      const open = new Set<string>()
      for (const cell of calendarCells) {
        if (!cell.date || cell.date < today || closedDateIsoSet.has(cell.date)) continue
        const ids = locationIdsConfiguredOnDate({
          isoDate: cell.date,
          scheduleRows: rotationEntry?.rows ?? [],
          anchorYmd: rotationEntry?.anchorYmd ?? null,
          locationIds: configuredLocationIds,
          overrides: scopedOverrides,
        })
        if (ids.length > 0) open.add(cell.date)
      }
      return open
    }

    const rotationEntry = professionalRotationContext[selectedProfId]
    const scheduleRows = rotationEntry?.rows ?? []
    const hasRecurring = scheduleRows.length > 0
    const overrideOnlyMode = !hasRecurring

    const workingDays = new Set(scheduleRows.map((row) => row.day_of_week))
    const profClosedFromRows = hasRecurring
      ? [0, 1, 2, 3, 4, 5, 6].filter((d) => !workingDays.has(d))
      : (professionalClosedWeekdays[selectedProfId] ?? [])
    const closedWeekdays = [...new Set([...businessClosedWeekdays, ...profClosedFromRows])]

    const overrideDateStrs = new Set(
      scopedOverrides
        .filter((row) => !row.is_day_block)
        .map((row) => String(row.override_date).slice(0, 10)),
    )

    const rotation: ProfessionalRotationContext | undefined = hasRecurring
      ? {
          rows: scheduleRows,
          anchorYmd: rotationEntry?.anchorYmd ?? null,
          locationId: null,
        }
      : undefined

    const open = new Set<string>()
    for (const cell of calendarCells) {
      if (!cell.date) continue
      if (
        isSelectableBookingDay(
          cell.date,
          closedWeekdays,
          closedDateIsoSet,
          overrideDateStrs,
          overrideOnlyMode,
          rotation,
        )
      ) {
        open.add(cell.date)
      }
    }
    return open
  }, [
    selectedProfId,
    configuredLocationIds,
    professionalRotationContext,
    professionalClosedWeekdays,
    businessClosedWeekdays,
    scopedOverrides,
    calendarCells,
    closedDateIsoSet,
    today,
  ])

  return (
    <>
      {/* Day header row */}
      <div className="shrink-0 grid grid-cols-7 border-b border-outline-variant/30 bg-surface-container-low/50">
        {DAY_ABBRS.map((d, i) => (
          <div
            key={d}
            className={[
              'py-2 sm:py-2.5 text-center text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider border-r border-outline-variant/20 last:border-r-0',
              i === 0 || i === 6 ? 'text-on-surface-variant' : 'text-outline',
            ].join(' ')}
          >
            {d}
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="grid grid-cols-7">
          {calendarCells.map((cell, idx) => {
            const col = idx % 7
            const isWeekend = col === 0 || col === 6

            if (!cell.date) {
              return (
                <div
                  key={`empty-${idx}`}
                  className={`min-h-[80px] sm:min-h-[110px] border-r border-b border-outline-variant/20 ${isWeekend ? 'bg-surface-container-low/50' : 'bg-surface/50'}`}
                />
              )
            }

            const isToday = cell.date === today
            const isPast = cell.date < today
            const dayReqs = requestsByDate[cell.date] ?? []
            const active = dayReqs
              .filter((r) => r.status !== 'cancelled')
              .slice()
              .sort((a, b) => (a.preferred_time ?? '').localeCompare(b.preferred_time ?? ''))
            const monthChipLimit = agendaNarrow ? 2 : 3
            const visibleReqs = active.slice(0, monthChipLimit)
            const hiddenCount = Math.max(0, active.length - visibleReqs.length)
            const cellDayClosed = closedDateIsoSet.has(cell.date)
            const cellClosedReason = cellDayClosed
              ? findApplicableClosedMenuRow(closedDates, cell.date, selectedProfId)?.reason ?? null
              : null
            const cellPlaceLabels = placeLabelsForCalendarDate(
              cell.date,
              scopedOverrides,
              locationsById,
              selectedProfId,
              professionalRotationContext,
              cellDayClosed,
              configuredLocationIds,
            )
            const isOpenOnline =
              Boolean(openOnlineDateSet?.has(cell.date)) && !cellDayClosed && !isPast
            const openDayPrimary = configuredLocationIds != null

            return (
              <button
                key={cell.date}
                type="button"
                onClick={(e) => {
                  if (agendaNarrow) {
                    setMonthDayCtx({ x: e.clientX, y: e.clientY, date: cell.date! })
                    return
                  }
                  onSelectDate(cell.date!)
                }}
                onContextMenu={(e) => {
                  e.preventDefault()
                  setMonthDayCtx({ x: e.clientX, y: e.clientY, date: cell.date! })
                }}
                className={[
                  'group relative flex min-h-[80px] sm:min-h-[110px] cursor-pointer touch-manipulation select-none flex-col border-r border-b border-outline-variant/20 p-1.5 sm:p-2.5 text-left transition-colors',
                  isToday
                    ? 'bg-primary/[0.06] hover:bg-primary/[0.09] ring-1 ring-inset ring-primary/30'
                    : isOpenOnline
                    ? openDayPrimary
                      ? 'bg-primary/[0.08] hover:bg-primary/[0.14] ring-1 ring-inset ring-primary/30'
                      : 'bg-emerald-500/[0.07] hover:bg-emerald-500/[0.12] ring-1 ring-inset ring-emerald-500/25'
                    : isWeekend
                    ? (isPast ? 'bg-surface-container-low/50 hover:bg-surface-container-low/80' : 'bg-surface-container-low/30 hover:bg-surface-container-low/50')
                    : isPast
                    ? 'bg-surface-container-lowest hover:bg-surface-container-low/30'
                    : 'bg-surface-container-lowest hover:bg-primary/[0.03]',
                  isPast && !isToday && active.length === 0 ? 'opacity-50' : '',
                  isPast && !isToday && active.length > 0 ? 'opacity-80' : '',
                  cellDayClosed ? CLOSED_BLOCKED_STRIPE : '',
                ].join(' ')}
              >
                <span className={[
                  'mb-1 sm:mb-1.5 flex h-6 w-6 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-full text-xs sm:text-sm font-bold',
                  isToday
                    ? 'bg-primary text-on-primary shadow-sm'
                    : isOpenOnline
                    ? openDayPrimary
                      ? 'bg-primary/15 text-primary'
                      : 'bg-emerald-600/15 text-emerald-800 dark:text-emerald-300'
                    : active.length > 0
                    ? 'text-on-surface'
                    : isWeekend
                    ? 'text-on-surface-variant'
                    : 'text-on-surface-variant/70',
                ].join(' ')}>
                  {cell.day}
                </span>
                <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-hidden">
                  {cellDayClosed ? <ClosedDayReasonChip reason={cellClosedReason} compact /> : null}
                  <DayPlaceChips labels={cellPlaceLabels} compact />
                  {visibleReqs.map((req) => {
                    const cfg = getBookingDisplayConfig(req)
                    const timeLabel = (req.preferred_time ?? '').slice(0, 5)
                    return (
                      <span
                        key={req.id}
                        title={`${timeLabel ? `${timeLabel} · ` : ''}${req.patient_name} · ${cfg.label}`}
                        className={[
                          'truncate rounded border px-1 py-0.5 text-[9px] sm:text-[10px] font-semibold leading-tight',
                          cfg.chip,
                        ].join(' ')}
                      >
                        {timeLabel ? `${timeLabel} ` : ''}
                        {req.patient_name}
                      </span>
                    )
                  })}
                  {hiddenCount > 0 ? (
                    <span className="truncate px-0.5 text-[9px] font-semibold text-on-surface-variant">
                      +{hiddenCount} mais
                    </span>
                  ) : null}
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {monthDayCtx ? (
        <div className="fixed inset-0 z-[90]" onPointerDown={() => setMonthDayCtx(null)}>
          <div
            className="absolute z-[91] min-w-[220px] overflow-hidden rounded-xl border border-outline-variant/40 bg-surface-container-lowest py-1 shadow-xl"
            style={{
              left: Math.min(monthDayCtx.x, typeof window !== 'undefined' ? window.innerWidth - 230 : monthDayCtx.x),
              top: Math.min(monthDayCtx.y, typeof window !== 'undefined' ? window.innerHeight - 200 : monthDayCtx.y),
            }}
            onPointerDown={(ev) => ev.stopPropagation()}
          >
            <button
              type="button"
              className="flex w-full cursor-pointer items-center gap-2 border-b border-outline-variant/30 px-3 py-2 text-left text-sm font-semibold text-on-surface hover:bg-surface-container-high"
              onClick={() => {
                const d = monthDayCtx.date
                setMonthDayCtx(null)
                onSelectDate(d)
              }}
            >
              <CalendarDays className="h-4 w-4 text-primary" aria-hidden /> Ver agenda deste dia
            </button>
            <button
              type="button"
              disabled={!selectedProfId || isPastCalendarDay(monthDayCtx.date)}
              title={
                isPastCalendarDay(monthDayCtx.date)
                  ? 'Não é possível fechar datas que já passaram.'
                  : !selectedProfId
                    ? 'Selecione um profissional na agenda — o bloqueio de dia é apenas da agenda dele.'
                    : undefined
              }
              className={[
                'flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium',
                selectedProfId && !isPastCalendarDay(monthDayCtx.date)
                  ? 'cursor-pointer text-on-surface hover:bg-surface-container-high'
                  : 'cursor-not-allowed text-outline opacity-50',
              ].join(' ')}
              onClick={() => {
                if (!selectedProfId || isPastCalendarDay(monthDayCtx.date)) return
                const targetDate = monthDayCtx.date
                setMonthDayCtx(null)
                closeDay.open(targetDate)
              }}
            >
              <CalendarX className="h-4 w-4 text-outline" aria-hidden /> Fechar agenda neste dia
            </button>
            {findApplicableClosedMenuRow(closedDates, monthDayCtx.date, selectedProfId)?.id ? (
              <button
                type="button"
                className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm font-medium text-on-surface hover:bg-surface-container-high"
                onClick={() => {
                  const row = findApplicableClosedMenuRow(closedDates, monthDayCtx.date, selectedProfId)
                  if (!row?.id) return
                  confirmProceed(
                    `Reabrir a agenda em ${brDateLabel(monthDayCtx.date)}?`,
                    () => {
                      setMonthDayCtx(null)
                      startTransit(async () => {
                        const fd = new FormData()
                        fd.set('id', row.id)
                        const res = await deleteClosedDate(fd)
                        if ('error' in res) {
                          toast.error(res.error)
                          return
                        }
                        coalescedRouterRefresh(router)
                      })
                    },
                    'Reabrir agenda',
                  )
                }}
              >
                <Undo2 className="h-4 w-4 text-outline" aria-hidden /> Reabrir agenda neste dia
              </button>
            ) : null}
            <button
              type="button"
              className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm font-medium text-on-surface hover:bg-surface-container-high"
              onClick={() => {
                const d = monthDayCtx.date
                setMonthDayCtx(null)
                onNovaConsulta(d)
              }}
            >
              <PlusCircle className="h-4 w-4 text-outline" aria-hidden /> Nova consulta neste dia
            </button>
          </div>
        </div>
      ) : null}

      {/* Legend */}
      <div className="shrink-0 flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-2.5 border-t border-outline-variant/20 bg-surface-container-low/60 text-xs font-medium text-on-surface-variant">
        <span>Legenda:</span>
        {configuredLocationIds != null ? (
          <span className="flex items-center gap-1.5 text-primary">
            <span className="inline-block h-3 w-6 shrink-0 rounded-[2px] bg-primary/20 ring-1 ring-primary/40" /> Dia da unidade
          </span>
        ) : (
          <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
            <span className="inline-block h-3 w-6 shrink-0 rounded-[2px] bg-emerald-500/20 ring-1 ring-emerald-500/40" /> Aberto online
          </span>
        )}
        <span className="flex items-center gap-1.5 text-primary">
          <span className="inline-block h-2 w-2 rounded-full bg-primary" /> Agendado
        </span>
        <span className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
          <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-amber-500" /> Aguardando
        </span>
        <span className="flex items-center gap-1.5 text-orange-700 dark:text-orange-400">
          <span className="inline-block h-2 w-2 rounded-full bg-orange-500" /> Pendente
        </span>
        <span className="flex flex-wrap items-center gap-1.5 text-red-600 dark:text-red-400 max-w-[200px] sm:max-w-none">
          <span
            className="inline-block h-3 w-6 shrink-0 rounded-[2px]"
            style={{
              backgroundImage:
                'repeating-linear-gradient(315deg, rgba(220,38,38,0.45) 0, rgba(220,38,38,0.45) 2px, transparent 2px, transparent 4px)',
            }}
          />{' '}
          Fechado / bloqueado
        </span>
        <span className="flex items-center gap-1.5 text-sky-700 dark:text-sky-300">
          <span className="inline-block h-3 w-6 shrink-0 rounded-[2px] bg-sky-500/20 ring-1 ring-sky-500/40" /> Temporário
        </span>
      </div>

      {closeDay.date ? (
        <CloseDayDialog
          date={closeDay.date}
          reason={closeDay.reason}
          pending={closeDay.pending}
          canSubmit={closeDay.canSubmit}
          onReasonChange={closeDay.setReason}
          onClose={closeDay.close}
          onSubmit={closeDay.submit}
        />
      ) : null}
    </>
  )
}

// â”€â”€ Main AgendaCalendar â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

interface Props {
  requests: BookingRequest[]
  businessId: string
  scheduleBlocks: ScheduleBlockDTO[]
  scheduleOverrides?: ScheduleOverrideDTO[]
  /** Buffer SSR inicial (hoje−30 / hoje+30) — marca o que já veio no first paint. */
  initialDateRange: { dateFrom: string; dateTo: string }
  /** Vista usada no first paint client (semana/mês). */
  initialLayout: 'week' | 'month'
  /** Escopo de listagem (mesmo do SSR) para refetch do buffer. */
  bookingListScope: {
    businessId: string
    professionalId?: string
    professionalIds?: string[]
    locationIds?: string[]
  }
  /** Dias com agenda fechada — listras; `professional_id` quando for só daquele profissional. */
  closedDates: AgendaCalendarClosedRow[]
  initialDate?: string
  /** Visualização padrão por profissional ao abrir/trocar filtro. */
  defaultCalendarViewByProfessionalId?: Record<string, CalendarDefaultView>
  customScheduleOptions?: {
    businessId: string
    services: Array<{ id: string; name: string; duration_min: number; price_cents: number | null; image_url: string | null; location_id?: string | null; location_ids?: string[] }>
    professionals: Array<{
      id: string
      name: string
      profession?: string | null
      practice_areas?: string[]
      specialty: string | null
      avatar_url: string | null
    }>
    locations: Array<{ id: string; name: string; is_main: boolean; address_city?: string | null }>
    /** Nome e cidade, inclusive unidade inativa, só para o rótulo do dia. */
    locationDirectory?: Array<{ id: string; name: string; address_city?: string | null }>
    closedWeekdays: number[]
    closedDates: AgendaCalendarClosedRow[]
    scheduleBlocks?: ScheduleBlockDTO[]
    locationSchedules: Record<string, PublicSchedule>
    professionalServiceLinks?: import('@/lib/booking/effective-services').ProfessionalServiceLinkRow[]
    /** @deprecated */
    professionalServices?: Record<string, string[]>
    professionalClosedWeekdays: Record<string, number[]>
    locationProfessionalClosedWeekdays: Record<string, Record<string, number[]>>
    locationProfessionals: Record<string, string[]>
    professionalRotationContext?: Record<string, import('@/lib/actions/professionals').PublicProfessionalRotationEntry>
    preferredProfessionalId?: string | null
  }
  activeSession?: ActiveSession | null
  returnReminderOptionsByProfessionalId?: Record<string, CheckoutReturnReminderOptions>
}

function resolveReturnReminderOptions(
  request: BookingRequest,
  optionsByProfessionalId?: Record<string, CheckoutReturnReminderOptions>,
): CheckoutReturnReminderOptions | undefined {
  if (!optionsByProfessionalId) return undefined
  if (request.professional_id && optionsByProfessionalId[request.professional_id]) {
    return optionsByProfessionalId[request.professional_id]
  }
  return optionsByProfessionalId.__default__
}

export function AgendaCalendar({
  requests,
  scheduleBlocks,
  scheduleOverrides = [],
  initialDateRange,
  initialLayout,
  bookingListScope,
  closedDates,
  initialDate,
  defaultCalendarViewByProfessionalId = {},
  customScheduleOptions,
  activeSession = null,
  returnReminderOptionsByProfessionalId,
}: Props) {
  const router = useRouter()
  const { professionals, selectedProfId, lockedProfId, mounted } = useProfessionalFilter()
  const { isTempProfessional } = useLinkedDelegationNav()
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth())
  const [selectedDate, setSelectedDate] = useState<string | null>(initialDate ?? null)
  const filterPid = selectedProfId ?? lockedProfId ?? null
  const [layout, setLayout] = useState<'month' | 'week'>(initialLayout)
  // Só reaplica a vista padrão ao trocar de profissional — não quando o mapa
  // SSR atualiza após o toggle (revalidatePath), senão o clique em Mês volta p/ Semana.
  const defaultViewByProfRef = useRef(defaultCalendarViewByProfessionalId)
  const pendingLayoutByProfRef = useRef<Partial<Record<string, CalendarDefaultView>>>({})
  const layoutSyncedProfRef = useRef<string | null>(null)

  useEffect(() => {
    const merged: Record<string, CalendarDefaultView> = { ...defaultCalendarViewByProfessionalId }
    for (const [id, view] of Object.entries(pendingLayoutByProfRef.current)) {
      if (!view) continue
      if (defaultCalendarViewByProfessionalId[id] === view) {
        delete pendingLayoutByProfRef.current[id]
      } else {
        merged[id] = view
      }
    }
    defaultViewByProfRef.current = merged
  }, [defaultCalendarViewByProfessionalId])

  useEffect(() => {
    if (!mounted) return
    const pid = selectedProfId ?? lockedProfId
    if (!pid) return
    if (layoutSyncedProfRef.current === pid) return
    layoutSyncedProfRef.current = pid
    const next = defaultViewByProfRef.current[pid] ?? 'week'
    setLayout(next)
  }, [mounted, selectedProfId, lockedProfId])

  const handleLayoutChange = (next: 'month' | 'week') => {
    setLayout(next)
    const pid = selectedProfId ?? lockedProfId
    if (pid) {
      pendingLayoutByProfRef.current[pid] = next
      defaultViewByProfRef.current = { ...defaultViewByProfRef.current, [pid]: next }
    }
    if (isTempProfessional) return
    if (!pid) return
    void setProfessionalDefaultCalendarView(pid, next)
  }
  const [weekOffset, setWeekOffset] = useState(0)
  const [agendaManualOpen, setAgendaManualOpen] = useState<AgendaManualOpenPayload | null>(null)
  const [manualFabOpenRequest, setManualFabOpenRequest] = useState<{ nonce: number } | null>(null)
  const [walkInOpenRequest, setWalkInOpenRequest] = useState<{ nonce: number } | null>(null)
  const [closedDayBanner, setClosedDayBanner] = useState<string | null>(null)
  const [doneBillingRequest, setDoneBillingRequest] = useState<BookingRequest | null>(null)
  const [paymentBillingRequest, setPaymentBillingRequest] = useState<BookingRequest | null>(null)
  const [daySheetOpen, setDaySheetOpen] = useState(false)
  const [bookingPatches, setBookingPatches] = useState<Record<string, Partial<BookingRequest>>>({})

  const [liveRequests, setLiveRequests] = useState(requests)
  const [liveBlocks, setLiveBlocks] = useState(scheduleBlocks)
  const [liveOverrides, setLiveOverrides] = useState(scheduleOverrides)
  const [loadedBuffer, setLoadedBuffer] = useState<AgendaDateRange>(initialDateRange)
  const [rangeLoading, setRangeLoading] = useState(false)
  const skipPropSyncOnceRef = useRef(true)
  const fetchGenRef = useRef(0)
  const loadedBufferRef = useRef(loadedBuffer)
  loadedBufferRef.current = loadedBuffer

  const visibleRange = useMemo(
    () =>
      agendaVisibleDateRange({
        layout: selectedDate ? 'day' : layout,
        selectedDate,
        weekOffset,
        year,
        month,
      }),
    [selectedDate, layout, weekOffset, year, month],
  )
  const visibleRangeKey = `${visibleRange.dateFrom}|${visibleRange.dateTo}`

  const scopeLocationIds = bookingListScope.locationIds

  const applyLocationFilterToBlocks = useCallback(
    (blocks: ScheduleBlockDTO[]) => {
      if (!scopeLocationIds || scopeLocationIds.length === 0) return blocks
      return blocks.filter((b) => b.location_id == null || scopeLocationIds.includes(b.location_id))
    },
    [scopeLocationIds],
  )

  const applyLocationFilterToOverrides = useCallback(
    (overrides: ScheduleOverrideDTO[]) => {
      if (!scopeLocationIds || scopeLocationIds.length === 0) return overrides
      return overrides.filter((o) => scopeLocationIds.includes(o.location_id))
    },
    [scopeLocationIds],
  )

  const loadBufferRange = useCallback(
    async (buffer: AgendaDateRange) => {
      const gen = ++fetchGenRef.current
      setRangeLoading(true)
      try {
        const [reqs, blocksRaw, overridesRaw] = await Promise.all([
          getBookingRequestsInDateRange({
            professionalId: bookingListScope.professionalId,
            professionalIds: bookingListScope.professionalIds,
            locationIds: bookingListScope.locationIds,
            dateFrom: buffer.dateFrom,
            dateTo: buffer.dateTo,
            includeConfirmationStatus: false,
          }),
          getScheduleBlocksForDashboardDateRange(buffer.dateFrom, buffer.dateTo),
          getScheduleOverridesForDashboardDateRange(buffer.dateFrom, buffer.dateTo),
        ])
        if (gen !== fetchGenRef.current) return
        setLiveRequests(reqs)
        setLiveBlocks(applyLocationFilterToBlocks(blocksRaw))
        setLiveOverrides(applyLocationFilterToOverrides(overridesRaw))
        setLoadedBuffer(buffer)
        setBookingPatches({})
      } finally {
        if (gen === fetchGenRef.current) setRangeLoading(false)
      }
    },
    [
      bookingListScope.professionalId,
      bookingListScope.professionalIds,
      bookingListScope.locationIds,
      applyLocationFilterToBlocks,
      applyLocationFilterToOverrides,
    ],
  )

  useEffect(() => {
    if (isAgendaRangeCoveredByBuffer(visibleRange, loadedBufferRef.current)) return
    let cancelled = false
    const nextBuffer = agendaBufferForVisibleRange(visibleRange)
    const timer = window.setTimeout(() => {
      if (cancelled) return
      void loadBufferRange(nextBuffer)
    }, 200)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [visibleRangeKey, visibleRange, loadBufferRange])

  useEffect(() => {
    if (skipPropSyncOnceRef.current) {
      skipPropSyncOnceRef.current = false
      return
    }
    // SSR refresh: se a vista ainda cabe no buffer inicial, sincroniza; senão refetch buffer centrado.
    if (isAgendaRangeCoveredByBuffer(visibleRange, initialDateRange)) {
      setLiveRequests(requests)
      setLiveBlocks(scheduleBlocks)
      setLiveOverrides(scheduleOverrides)
      setLoadedBuffer(initialDateRange)
      setBookingPatches({})
      return
    }
    void loadBufferRange(agendaBufferForVisibleRange(visibleRange))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só reage a refresh das props SSR
  }, [requests, scheduleBlocks, scheduleOverrides])

  const scheduledIdsKey = useMemo(
    () =>
      liveRequests
        .filter((r) => r.status === 'scheduled')
        .map((r) => r.id)
        .sort()
        .join(','),
    [liveRequests],
  )

  useEffect(() => {
    if (!scheduledIdsKey) return
    const ids = scheduledIdsKey.split(',').filter(Boolean)
    let cancelled = false
    void getConfirmationWhatsAppFailedIdsAction(ids).then((res) => {
      if (cancelled || 'error' in res) return
      if (res.failedIds.length === 0) return
      setBookingPatches((prev) => {
        const next = { ...prev }
        for (const id of res.failedIds) {
          next[id] = { ...next[id], confirmation_whatsapp_failed: true }
        }
        return next
      })
    })
    return () => {
      cancelled = true
    }
  }, [scheduledIdsKey])

  const patchBooking = useCallback((id: string, patch: Partial<BookingRequest>) => {
    setBookingPatches((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }))
  }, [])

  const fireNovaConsulta = (isoDate: string, preferredTime?: string | null) => {
    void (async () => {
      const time = preferredTime?.trim().slice(0, 5) ?? ''
      const profIdForConfirm =
        selectedProfId ?? lockedProfId ?? customScheduleOptions?.preferredProfessionalId ?? null

      // Confirma antes de abrir se o horário da grade não está nos slots disponíveis
      // (mesma fonte do modal — cobre fallback de horário do negócio).
      if (time && customScheduleOptions && /^([01]\d|2[0-3]):([0-5]\d)$/.test(time)) {
        const locationId = resolveManualBookingLocationId({
          locations: customScheduleOptions.locations,
          locationProfessionals: customScheduleOptions.locationProfessionals,
          professionalId: profIdForConfirm,
        })
        let outsideGrade = false
        try {
          const available = await getAvailableSlots(
            customScheduleOptions.businessId,
            isoDate.slice(0, 10),
            30,
            profIdForConfirm ?? undefined,
            locationId || undefined,
          )
          outsideGrade = !available.some((slot) => slot.slice(0, 5) === time)
        } catch {
          const confirmMsg = getOutsideHoursConfirmMessage({
            isoDate,
            preferredTime: time,
            professionalId: profIdForConfirm,
            locations: customScheduleOptions.locations,
            locationProfessionals: customScheduleOptions.locationProfessionals,
            locationSchedules: customScheduleOptions.locationSchedules,
            businessClosedWeekdays: customScheduleOptions.closedWeekdays,
            businessClosedDates: customScheduleOptions.closedDates,
            professionalClosedWeekdays: customScheduleOptions.professionalClosedWeekdays,
            locationProfessionalClosedWeekdays: customScheduleOptions.locationProfessionalClosedWeekdays,
            professionalRotationContext: customScheduleOptions.professionalRotationContext ?? {},
            scheduleOverrides: liveOverrides,
          })
          if (confirmMsg && !window.confirm(confirmMsg)) return
          outsideGrade = false
        }
        if (outsideGrade) {
          const ok = window.confirm(
            `${time} não está na grade de horários disponíveis neste dia. Deseja continuar mesmo assim?`,
          )
          if (!ok) return
        }
      }

      setAgendaManualOpen({
        nonce: Date.now(),
        preferredDate: isoDate,
        preferredTime: preferredTime ?? null,
      })
    })()
  }

  const fireNovaConsultaFromBooking = useCallback((request: BookingRequest) => {
    setAgendaManualOpen({
      nonce: Date.now(),
      preferredDate: todayStr(),
      preferredTime: null,
      patientName: request.patient_name,
      patientPhone: request.patient_phone,
      patientConvenio: request.patient_convenio,
      serviceId: request.service_id,
      serviceName: request.service_name,
      serviceDurationMin: request.service_duration_min,
      professionalId: request.professional_id,
      professionalName: request.professional_name,
      isNovaConsulta: true,
    })
  }, [])

  const fireNovaConsultaFromHold = useCallback((block: ScheduleBlockDTO) => {
    setAgendaManualOpen({
      nonce: Date.now(),
      preferredDate: block.blocked_date.slice(0, 10),
      preferredTime: snapHmToQuarterHour(block.start_time),
      holdBlockId: block.id,
      patientName: block.hold_contact_name,
      patientPhone: block.hold_contact_phone,
      patientConvenio: block.hold_convenio,
      notes: block.reason,
    })
  }, [])

  const announceDayClosed = useCallback((iso: string) => {
    setClosedDayBanner(
      `Agenda fechada em ${brDateLabel(iso)}. O agendamento público não oferece mais horários nesta data.`,
    )
  }, [])

  useEffect(() => {
    if (!closedDayBanner) return
    const id = window.setTimeout(() => setClosedDayBanner(null), 7500)
    return () => window.clearTimeout(id)
  }, [closedDayBanner])

  const closedDatesForView = useMemo(() => {
    if (!filterPid) return closedDates.filter((c) => (c.professional_id ?? null) == null)
    return closedDates.filter(
      (c) => (c.professional_id ?? null) == null || c.professional_id === filterPid,
    )
  }, [closedDates, filterPid])

  const closedDateIsoSet = useMemo(
    () => new Set(closedDatesForView.map((d) => String(d.date).slice(0, 10))),
    [closedDatesForView],
  )

  const blocksForView = useMemo(
    () => filterBlocksForProfessional(liveBlocks, selectedProfId ?? lockedProfId ?? null),
    [liveBlocks, selectedProfId, lockedProfId],
  )

  const overridesForView = useMemo(
    () => filterOverridesForProfessional(liveOverrides, selectedProfId ?? lockedProfId ?? null),
    [liveOverrides, selectedProfId, lockedProfId],
  )

  const locationsById = useMemo(() => {
    const map: Record<string, DayPlaceInfo> = {}
    const source = customScheduleOptions?.locationDirectory?.length
      ? customScheduleOptions.locationDirectory
      : (customScheduleOptions?.locations ?? [])
    for (const loc of source) {
      map[loc.id] = {
        name: loc.name,
        city: loc.address_city ?? null,
      }
    }
    return map
  }, [customScheduleOptions?.locationDirectory, customScheduleOptions?.locations])

  const configuredLocationIds = useMemo(
    () =>
      isTempProfessional
        ? (customScheduleOptions?.locations ?? []).map((location) => location.id)
        : null,
    [isTempProfessional, customScheduleOptions?.locations],
  )

  const filteredRequests = useMemo(() => {
    const merged = liveRequests.map((r) => {
      const patched = bookingPatches[r.id] ? ({ ...r, ...bookingPatches[r.id] } as BookingRequest) : r
      if (
        activeSession &&
        patched.id === activeSession.id &&
        !patched.session_started_at
      ) {
        return { ...patched, session_started_at: activeSession.session_started_at }
      }
      return patched
    })
    if (!selectedProfId) return merged
    const prof = professionals.find((p) => p.id === selectedProfId)
    return merged.filter((r) => {
      if (r.professional_id === selectedProfId) return true
      if (r.professional_id == null && prof && r.professional_name === prof.name) return true
      return false
    })
  }, [liveRequests, bookingPatches, professionals, selectedProfId, activeSession])

  const requestsByDate = useMemo(() => {
    const map: Record<string, BookingRequest[]> = {}
    for (const r of filteredRequests) {
      if (!r.preferred_date) continue
      if (!map[r.preferred_date]) map[r.preferred_date] = []
      map[r.preferred_date].push(r)
    }
    return map
  }, [filteredRequests])

  const handlePrevMonth = () => {
    if (month === 0) { setMonth(11); setYear(y => y - 1) }
    else setMonth(m => m - 1)
  }
  const handleNextMonth = () => {
    if (month === 11) { setMonth(0); setYear(y => y + 1) }
    else setMonth(m => m + 1)
  }
  const handleToday = () => {
    const n = new Date()
    setYear(n.getFullYear())
    setMonth(n.getMonth())
    setWeekOffset(0)
  }

  const weekLabel = useMemo(() => {
    const base = new Date()
    const dow = base.getDay()
    const sunday = new Date(base)
    sunday.setDate(base.getDate() - dow + weekOffset * 7)
    const saturday = new Date(sunday)
    saturday.setDate(sunday.getDate() + 6)
    const sm = String(sunday.getMonth() + 1).padStart(2, '0')
    const sd = String(sunday.getDate()).padStart(2, '0')
    const em = String(saturday.getMonth() + 1).padStart(2, '0')
    const ed = String(saturday.getDate()).padStart(2, '0')
    const ey = saturday.getFullYear()
    if (sm === em) return `${sd} – ${ed}/${em}/${ey}`
    return `${sd}/${sm} – ${ed}/${em}/${ey}`
  }, [weekOffset])

  const toolbarTitle = useMemo<ReactNode>(() => {
    if (selectedDate) {
      const [y, m, d] = selectedDate.split('-')
      const dow = new Date(selectedDate + 'T00:00:00').getDay()
      return (
        <span className="flex flex-col items-start gap-0.5 leading-tight text-left">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
            {DAY_ABBRS[dow]}
          </span>
          <span className="text-sm sm:text-base font-bold text-on-surface tabular-nums">
            {d}/{m}/{y}
          </span>
        </span>
      )
    }
    if (layout === 'week') return weekLabel
    return `${MONTH_NAMES[month]} ${year}`
  }, [selectedDate, layout, weekLabel, month, year])

  const [noticeMessage, setNoticeMessage] = useState<string | null>(null)
  const [confirmConfig, setConfirmConfig] = useState<{
    message: string
    onConfirm: () => void
    confirmLabel: string
    danger?: boolean
  } | null>(null)

  const showNotice = useCallback((message: string) => {
    setNoticeMessage(message)
  }, [])

  const confirmProceed = useCallback(
    (message: string, onConfirm: () => void, confirmLabel = 'Confirmar', danger = false) => {
      setConfirmConfig({ message, onConfirm, confirmLabel, danger })
    },
    [],
  )

  const activeProfId = selectedProfId ?? lockedProfId ?? customScheduleOptions?.preferredProfessionalId ?? null
  const noProfForQuickActions =
    (customScheduleOptions?.professionals.length ?? 0) > 0 && !activeProfId

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col bg-surface-container-lowest dark:bg-surface-container-lowest">
      <Toolbar
        title={toolbarTitle}
        layout={selectedDate ? 'day' : layout}
        onPrev={layout === 'week' && !selectedDate ? () => setWeekOffset(o => o - 1) : handlePrevMonth}
        onNext={layout === 'week' && !selectedDate ? () => setWeekOffset(o => o + 1) : handleNextMonth}
        onToday={handleToday}
        onLayoutChange={handleLayoutChange}
        isDay={!!selectedDate}
        onBackFromDay={() => setSelectedDate(null)}
        onPrint={selectedDate ? () => setDaySheetOpen(true) : undefined}
      />

      {rangeLoading ? (
        <div
          className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 bg-surface-container-low/30 px-4"
          role="status"
          aria-live="polite"
          aria-busy="true"
        >
          <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden />
          <p className="text-sm font-semibold text-on-surface">Carregando agenda…</p>
          <p className="text-xs text-on-surface-variant">Buscando os dias deste período</p>
        </div>
      ) : selectedDate ? (
        <DayContent
          date={selectedDate}
          requests={requestsByDate[selectedDate] ?? []}
          scheduleBlocks={blocksForView}
          scheduleOverrides={overridesForView}
          locationsById={locationsById}
          professionalRotationContext={customScheduleOptions?.professionalRotationContext ?? {}}
          configuredLocationIds={configuredLocationIds}
          selectedProfId={selectedProfId ?? lockedProfId ?? null}
          onNovaConsulta={fireNovaConsulta}
          onNewConsultationFromBooking={fireNovaConsultaFromBooking}
          onConvertHoldToBooking={fireNovaConsultaFromHold}
          onDayMarkedClosed={announceDayClosed}
          closedDateIsoSet={closedDateIsoSet}
          closedDates={closedDates}
          showNotice={showNotice}
          confirmProceed={confirmProceed}
          onOpenDoneBilling={setDoneBillingRequest}
          onOpenPaymentBilling={setPaymentBillingRequest}
          onPatchBooking={patchBooking}
        />
      ) : layout === 'week' ? (
        <WeekContent
          weekOffset={weekOffset}
          requestsByDate={requestsByDate}
          onSelectDate={setSelectedDate}
          scheduleBlocks={blocksForView}
          scheduleOverrides={overridesForView}
          locationsById={locationsById}
          professionalRotationContext={customScheduleOptions?.professionalRotationContext ?? {}}
          configuredLocationIds={configuredLocationIds}
          selectedProfId={selectedProfId ?? lockedProfId ?? null}
          onNovaConsulta={fireNovaConsulta}
          onNewConsultationFromBooking={fireNovaConsultaFromBooking}
          onConvertHoldToBooking={fireNovaConsultaFromHold}
          onDayMarkedClosed={announceDayClosed}
          closedDateIsoSet={closedDateIsoSet}
          closedDates={closedDates}
          showNotice={showNotice}
          confirmProceed={confirmProceed}
          onOpenDoneBilling={setDoneBillingRequest}
          onOpenPaymentBilling={setPaymentBillingRequest}
          onPatchBooking={patchBooking}
        />
      ) : (
        <MonthContent
          year={year}
          month={month}
          requestsByDate={requestsByDate}
          onSelectDate={setSelectedDate}
          onNovaConsulta={fireNovaConsulta}
          onDayMarkedClosed={announceDayClosed}
          closedDateIsoSet={closedDateIsoSet}
          scheduleOverrides={overridesForView}
          locationsById={locationsById}
          selectedProfId={selectedProfId ?? lockedProfId ?? null}
          closedDates={closedDates}
          showNotice={showNotice}
          confirmProceed={confirmProceed}
          businessClosedWeekdays={customScheduleOptions?.closedWeekdays ?? []}
          professionalClosedWeekdays={customScheduleOptions?.professionalClosedWeekdays ?? {}}
          professionalRotationContext={customScheduleOptions?.professionalRotationContext ?? {}}
          configuredLocationIds={configuredLocationIds}
        />
      )}

      {paymentBillingRequest ? (
        <ConsultationPaymentModal
          request={paymentBillingRequest}
          onClose={() => setPaymentBillingRequest(null)}
          onSuccess={() => {
            setPaymentBillingRequest(null)
            coalescedRouterRefresh(router)
          }}
        />
      ) : null}

      {doneBillingRequest ? (
        <FinalizeConsultationBillingModal
          request={doneBillingRequest}
          heading="Concluir consulta"
          submitLabel="Concluir consulta"
          initialReturnReminderOptions={resolveReturnReminderOptions(
            doneBillingRequest,
            returnReminderOptionsByProfessionalId,
          )}
          submitBilling={(payload) =>
            markBookingDoneWithBilling(
              doneBillingRequest.id,
              payload.billing,
              payload.returnIntervalMonths !== undefined
                ? { intervalMonths: payload.returnIntervalMonths }
                : undefined,
            )
          }
          onClose={() => setDoneBillingRequest(null)}
          onSuccess={() => {
            setDoneBillingRequest(null)
            coalescedRouterRefresh(router)
          }}
        />
      ) : null}

      {customScheduleOptions ? (
        <>
        <AgendaQuickActionsFab
          manualDisabled={noProfForQuickActions}
          manualDisabledReason="Selecione um profissional na agenda para criar um agendamento"
          showWalkIn={!isTempProfessional}
          walkInDisabled={noProfForQuickActions || Boolean(activeSession)}
          walkInDisabledReason={
            activeSession
              ? 'Encerre a sessão em andamento antes de iniciar outra'
              : 'Selecione um profissional na agenda para atender agora'
          }
          onManualBooking={() => setManualFabOpenRequest({ nonce: Date.now() })}
          onWalkIn={() => setWalkInOpenRequest({ nonce: Date.now() })}
        />
        <AgendaCustomScheduleModal
          businessId={customScheduleOptions.businessId}
          services={customScheduleOptions.services}
          professionals={customScheduleOptions.professionals}
          locations={customScheduleOptions.locations}
          closedWeekdays={customScheduleOptions.closedWeekdays}
          closedDates={customScheduleOptions.closedDates}
          locationSchedules={customScheduleOptions.locationSchedules}
          professionalServiceLinks={customScheduleOptions.professionalServiceLinks}
          professionalServices={customScheduleOptions.professionalServices}
          professionalClosedWeekdays={customScheduleOptions.professionalClosedWeekdays}
          locationProfessionalClosedWeekdays={customScheduleOptions.locationProfessionalClosedWeekdays}
          locationProfessionals={customScheduleOptions.locationProfessionals}
          professionalRotationContext={customScheduleOptions.professionalRotationContext}
          preferredProfessionalId={activeProfId}
          preferredProfessionalName={
            professionals.find(p => p.id === activeProfId)?.name ?? null
          }
          initialDate={selectedDate}
          agendaManualOpen={agendaManualOpen}
          fabOpenRequest={manualFabOpenRequest}
          showFab={false}
          scheduleBlocks={customScheduleOptions.scheduleBlocks ?? liveBlocks}
          scheduleOverrides={liveOverrides}
        />
        <WalkInSessionLauncher
          variant="none"
          requireProfessional
          allowWalkIn={!isTempProfessional}
          activeSession={activeSession}
          openRequest={walkInOpenRequest}
          formOptions={{
            businessId: customScheduleOptions.businessId,
            services: customScheduleOptions.services.map((s) => ({
              id: s.id,
              name: s.name,
              duration_min: s.duration_min,
              price_cents: s.price_cents,
              location_id: s.location_id,
              location_ids: s.location_ids,
            })),
            professionals: customScheduleOptions.professionals.map((p) => ({
              id: p.id,
              name: p.name,
            })),
            locations: customScheduleOptions.locations,
            preferredProfessionalId: activeProfId,
            professionalServiceLinks: customScheduleOptions.professionalServiceLinks,
          }}
        />
        </>
      ) : null}

      {noticeMessage != null ? (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="agenda-notice-title"
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/45 p-4"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) setNoticeMessage(null)
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-6 shadow-xl"
            onPointerDown={(ev) => ev.stopPropagation()}
          >
            <div className="flex gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Info className="h-5 w-5" aria-hidden />
              </span>
              <p id="agenda-notice-title" className="min-w-0 flex-1 text-sm font-medium leading-snug text-on-surface">
                {noticeMessage}
              </p>
            </div>
            <button
              type="button"
              className="mt-5 w-full cursor-pointer rounded-xl bg-primary px-4 py-3 text-sm font-bold text-on-primary"
              onClick={() => setNoticeMessage(null)}
            >
              Entendi
            </button>
          </div>
        </div>
      ) : null}

      {confirmConfig ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/45 p-4"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) setConfirmConfig(null)
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-6 shadow-xl"
            onPointerDown={(ev) => ev.stopPropagation()}
          >
            <p className="text-sm font-medium leading-snug text-on-surface">{confirmConfig.message}</p>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                className="flex-1 cursor-pointer rounded-xl border border-outline-variant px-4 py-3 text-sm font-semibold text-on-surface-variant hover:bg-surface-container"
                onClick={() => setConfirmConfig(null)}
              >
                Não
              </button>
              <button
                type="button"
                className={`flex-1 cursor-pointer rounded-xl px-4 py-3 text-sm font-bold ${
                  confirmConfig.danger
                    ? 'bg-error text-on-error hover:brightness-95'
                    : 'bg-primary text-on-primary'
                }`}
                onClick={() => {
                  confirmConfig.onConfirm()
                  setConfirmConfig(null)
                }}
              >
                {confirmConfig.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {closedDayBanner ? (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-auto fixed left-1/2 z-[120] flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-start gap-3 rounded-2xl border border-tertiary/30 bg-surface-container-lowest px-4 py-3 shadow-ambient dark:border-tertiary/40 bottom-[calc(5.5rem+env(safe-area-inset-bottom,0px))] md:bottom-6 md:max-w-md"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-tertiary" aria-hidden />
          <p className="min-w-0 flex-1 text-sm font-medium leading-snug text-on-surface">{closedDayBanner}</p>
          <button
            type="button"
            aria-label="Fechar aviso"
            className="-m-1 shrink-0 rounded-lg p-1 text-on-surface-variant hover:bg-surface-container cursor-pointer"
            onClick={() => setClosedDayBanner(null)}
          >
            <span className="sr-only">Fechar</span>
            <span className="text-lg leading-none">&times;</span>
          </button>
        </div>
      ) : null}
      {daySheetOpen && selectedDate ? (
        <DaySheetPrint
          dateIso={selectedDate}
          requests={requestsByDate[selectedDate] ?? []}
          professionalName={
            professionals.find((professional) => professional.id === (selectedProfId ?? lockedProfId))?.name ??
            null
          }
          locationsById={locationsById}
          onClose={() => setDaySheetOpen(false)}
        />
      ) : null}
    </div>
  )
}