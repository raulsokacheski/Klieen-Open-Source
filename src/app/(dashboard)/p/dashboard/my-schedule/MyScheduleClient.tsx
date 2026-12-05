'use client'

import { useState, useTransition, useCallback, useEffect, useRef, useMemo } from 'react'
import {
  getProfessionalSchedule,
  saveProfessionalSchedule,
  getProfessionalLocationSchedules,
  getProfessionalFortnightAnchor,
  saveProfessionalFortnightAnchor,
  type ProfScheduleDay,
  type ProfScheduleSegment,
  type ProfessionalLocationScheduleRow,
} from '@/lib/actions/professionals'
import {
  cyclePhaseLabel,
  cyclePhaseReferenceYmdLocal,
  cyclePhasesForWeeks,
  nextOccurrenceWeekdayYmdLocal,
  pickNonConflictingSchedulePhase,
  scheduleCycleModeLabel,
  schedulePhasesConflictOnSameWeekday,
  type ScheduleCycleWeeks,
  type SchedulePhase,
} from '@/lib/scheduling/fortnight'
import { useProfessionalFilter } from '@/app/(dashboard)/ProfessionalFilterContext'
import type { Location } from '@/lib/actions/locations'
import { locationSecondaryLabel } from '@/lib/locations/display'
import {
  Clock,
  Loader2,
  CheckCircle2,
  XCircle,
  Building2,
  AlertTriangle,
  CalendarDays,
  Sun,
  Moon,
  Plus,
  Trash2,
  UtensilsCrossed,
  MapPin,
  Search,
} from 'lucide-react'
import { toast } from '@/lib/toast'

const DAY_ABBR = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const DAY_FULL = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
]

function parseMinutes(value: string): number {
  const [h, m] = value.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return -1
  return h * 60 + m
}

function hasTimeOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
  const aStart = parseMinutes(startA)
  const aEnd = parseMinutes(endA)
  const bStart = parseMinutes(startB)
  const bEnd = parseMinutes(endB)
  if (aStart < 0 || aEnd < 0 || bStart < 0 || bEnd < 0) return false
  if (aEnd <= aStart || bEnd <= bStart) return false
  return aStart < bEnd && bStart < aEnd
}

function resolveDayCyclePhases(day: ProfScheduleDay): SchedulePhase[] {
  if (day.schedule_cycle_weeks <= 1) return [-1]
  if (day.cycle_phases?.filter(p => p >= 0).length) {
    return [...new Set(day.cycle_phases.filter(p => p >= 0))].sort((a, b) => a - b)
  }
  return day.fortnight_phase >= 0 ? [day.fortnight_phase] : [-1]
}

function segmentsForDayPhase(day: ProfScheduleDay, phase: SchedulePhase): ProfScheduleSegment[] {
  if (phase >= 0 && day.segments_by_phase?.[phase]?.length) {
    return day.segments_by_phase[phase]!
  }
  return day.segments
}

function phaseConflictsWithOtherLocations(
  phase: SchedulePhase,
  cycleWeeks: ScheduleCycleWeeks,
  segments: ProfScheduleSegment[],
  otherRows: ProfessionalLocationScheduleRow[],
  currentLocationId: string | null,
  dayOfWeek: number,
): boolean {
  return getPhaseConflictLocationIds(
    phase,
    cycleWeeks,
    segments,
    otherRows,
    currentLocationId,
    dayOfWeek,
  ).length > 0
}

function getPhaseConflictLocationIds(
  phase: SchedulePhase,
  cycleWeeks: ScheduleCycleWeeks,
  segments: ProfScheduleSegment[],
  otherRows: ProfessionalLocationScheduleRow[],
  currentLocationId: string | null,
  dayOfWeek: number,
): string[] {
  const ids = new Set<string>()
  for (const row of otherRows) {
    if (!row.location_id || row.location_id === currentLocationId) continue
    if (row.day_of_week !== dayOfWeek) continue
    const phaseThere = row.fortnight_phase ?? -1
    const cycleThere = (row.schedule_cycle_weeks ?? 1) as ScheduleCycleWeeks
    if (!schedulePhasesConflictOnSameWeekday(phase, phaseThere, cycleWeeks, cycleThere)) {
      continue
    }
    const overlaps = segments.some(seg =>
      hasTimeOverlap(seg.start_time, seg.end_time, row.start_time, row.end_time),
    )
    if (overlaps) ids.add(row.location_id)
  }
  return [...ids]
}

function applyDayCyclePhase(day: ProfScheduleDay, phase: SchedulePhase): ProfScheduleDay {
  const stored: Partial<Record<SchedulePhase, ProfScheduleSegment[]>> = {
    ...(day.segments_by_phase ?? {}),
    [day.fortnight_phase]: day.segments.map(s => ({ ...s })),
  }
  if (!stored[phase]) {
    stored[phase] = day.segments.map(s => ({ ...s }))
  }
  const nextSegments = (stored[phase] ?? day.segments).map(s => ({ ...s }))
  return {
    ...day,
    fortnight_phase: phase,
    schedule_cycle_weeks: day.schedule_cycle_weeks,
    cycle_phases: [phase],
    segments: nextSegments,
    segments_by_phase: { ...stored, [phase]: nextSegments },
  }
}

function pickNonConflictingPhaseForDay(
  cycleWeeks: ScheduleCycleWeeks,
  segments: ProfScheduleSegment[],
  otherRows: ProfessionalLocationScheduleRow[],
  currentLocationId: string | null,
  dayOfWeek: number,
): SchedulePhase {
  return pickNonConflictingSchedulePhase(cycleWeeks, phase =>
    phaseConflictsWithOtherLocations(
      phase,
      cycleWeeks,
      segments,
      otherRows,
      currentLocationId,
      dayOfWeek,
    ),
  )
}

function minutesToHHMM(total: number): string {
  const h = Math.floor(total / 60)
  const m = total % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

function reindexSegments(segments: ProfScheduleSegment[]): ProfScheduleSegment[] {
  return segments.map((s, i) => ({ ...s, segment_index: i }))
}

function defaultSegmentTemplate(index: number): ProfScheduleSegment {
  return {
    segment_index: index,
    start_time: '08:00',
    end_time: '17:00',
    break_start: null,
    break_end: null,
  }
}

function getInitials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(n => n[0])
    .join('')
    .toUpperCase()
}

const AVATAR_COLORS = [
  'from-blue-500 to-indigo-600',
  'from-violet-500 to-purple-600',
  'from-emerald-500 to-teal-600',
  'from-orange-500 to-amber-600',
  'from-rose-500 to-pink-600',
  'from-cyan-500 to-sky-600',
]

function avatarColor(id: string) {
  let n = 0
  for (let i = 0; i < id.length; i++) n += id.charCodeAt(i)
  return AVATAR_COLORS[n % AVATAR_COLORS.length]
}

function emptyWeek(): ProfScheduleDay[] {
  return [0, 1, 2, 3, 4, 5, 6].map(d => ({
    day_of_week: d,
    is_working: false,
    segments: [],
    fortnight_phase: -1,
    schedule_cycle_weeks: 1,
  }))
}

/** Validação alinhada ao servidor; retorna mensagens ou vazio se OK para persistir. */
function computeIntraDayScheduleErrors(days: ProfScheduleDay[]): string[] {
  const messages: string[] = []
  for (const d of days) {
    if (!d.is_working || d.segments.length === 0) continue
    for (const seg of d.segments) {
      if (seg.end_time <= seg.start_time) {
        messages.push(`${DAY_FULL[d.day_of_week]}: saída depois da entrada em cada período.`)
        break
      }
      const hasLunch = Boolean(seg.break_start || seg.break_end)
      if (hasLunch) {
        if (!seg.break_start || !seg.break_end) {
          messages.push(`${DAY_FULL[d.day_of_week]}: informe início e fim da pausa ou desative.`)
          break
        }
        if (seg.break_end <= seg.break_start) {
          messages.push(`${DAY_FULL[d.day_of_week]}: pausa inválida.`)
          break
        }
        const s = parseMinutes(seg.start_time)
        const e = parseMinutes(seg.end_time)
        const bs = parseMinutes(seg.break_start)
        const be = parseMinutes(seg.break_end)
        if (bs < s || be > e) {
          messages.push(`${DAY_FULL[d.day_of_week]}: a pausa deve ficar dentro do período.`)
          break
        }
      }
    }
    const sorted = [...d.segments].sort(
      (a, b) => parseMinutes(a.start_time) - parseMinutes(b.start_time),
    )
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        if (
          hasTimeOverlap(
            sorted[i]!.start_time,
            sorted[i]!.end_time,
            sorted[j]!.start_time,
            sorted[j]!.end_time,
          )
        ) {
          messages.push(`${DAY_FULL[d.day_of_week]}: períodos não podem se sobrepor.`)
          i = sorted.length
          break
        }
      }
    }
  }
  return messages
}

function sortScheduleDays(days: ProfScheduleDay[]): ProfScheduleDay[] {
  return [...days].sort((a, b) => a.day_of_week - b.day_of_week)
}

interface Props {
  locations: Location[]
  initialLocationId: string | null
  initialSchedule: ProfScheduleDay[]
  variant?: 'default' | 'manage'
}

export function MyScheduleClient({
  locations,
  initialLocationId,
  initialSchedule,
  variant = 'default',
}: Props) {
  const isManageVariant = variant === 'manage'
  const sortedInitialSchedule = useMemo(
    () => sortScheduleDays(initialSchedule),
    [initialSchedule],
  )
  const { selectedProfId, professionals } = useProfessionalFilter()
  const mountedRef = useRef(false)
  const selectedLocationIdRef = useRef<string | null>(isManageVariant ? initialLocationId : null)
  /** Invalida carregamentos antigos ao trocar de unidade em sequência. */
  const scheduleLoadGenRef = useRef(0)
  const lastPersistedDaysRef = useRef<string | null>(
    isManageVariant && initialLocationId
      ? JSON.stringify(sortedInitialSchedule)
      : JSON.stringify(emptyWeek()),
  )
  const daysRef = useRef<ProfScheduleDay[]>(
    isManageVariant && initialLocationId ? sortedInitialSchedule : emptyWeek(),
  )
  const conflictRowsRef = useRef<
    Array<{
      day_of_week: number
      current_start: string
      current_end: string
      conflict_start: string
      conflict_end: string
      conflict_location_name: string
    }>
  >([])
  const [selectedLocationId, setSelectedLocationId] = useState<string | null>(
    isManageVariant ? initialLocationId : null,
  )
  const [locationSearch, setLocationSearch] = useState('')
  const [locationFilter, setLocationFilter] = useState<'all' | 'configured'>('all')
  const [days, setDays] = useState<ProfScheduleDay[]>(() =>
    isManageVariant && initialLocationId ? sortedInitialSchedule : emptyWeek(),
  )
  const [selectedDay, setSelectedDay] = useState<number | null>(() => {
    if (!isManageVariant || !initialLocationId) return null
    const first = sortedInitialSchedule.find((d) => d.is_working)
    return first?.day_of_week ?? null
  })
  /** Cobre o await do server action; useTransition não mantém pending durante todo o fetch. */
  const [isScheduleLoading, setIsScheduleLoading] = useState(false)
  const [, startSaveTransition] = useTransition()
  const [fortnightAnchor, setFortnightAnchor] = useState<string | null>(null)
  const [quinzenalBusy, setQuinzenalBusy] = useState(false)

  const [otherLocationSchedules, setOtherLocationSchedules] = useState<ProfessionalLocationScheduleRow[]>([])
  const [, startConflictTransition] = useTransition()

  const loadLocationSchedules = useCallback((profId: string) => {
    startConflictTransition(async () => {
      const rows = await getProfessionalLocationSchedules(profId)
      setOtherLocationSchedules(rows)
    })
  }, [startConflictTransition])

  const loadSchedule = useCallback((profId: string, locationId: string | null) => {
    setSelectedDay(null)
    if (locationId == null) {
      scheduleLoadGenRef.current += 1
      setIsScheduleLoading(false)
      const blank = emptyWeek()
      lastPersistedDaysRef.current = JSON.stringify(blank)
      setDays(blank)
      return
    }

    const loadGen = ++scheduleLoadGenRef.current
    setIsScheduleLoading(true)
    toast.dismissAutosave('schedule')

    const blank = emptyWeek()
    lastPersistedDaysRef.current = JSON.stringify(blank)
    setDays(blank)

    void (async () => {
      try {
        const schedule = await getProfessionalSchedule(profId, locationId)
        if (scheduleLoadGenRef.current !== loadGen) return
        const sorted = [...schedule].sort((a, b) => a.day_of_week - b.day_of_week)
        lastPersistedDaysRef.current = JSON.stringify(sorted)
        setDays(sorted)
        const first = sorted.find(d => d.is_working)
        setSelectedDay(first?.day_of_week ?? null)
      } catch {
        if (scheduleLoadGenRef.current !== loadGen) return
        const fallback = emptyWeek()
        lastPersistedDaysRef.current = JSON.stringify(fallback)
        setDays(fallback)
        toast.error('Não foi possível carregar os horários desta unidade.')
      } finally {
        if (scheduleLoadGenRef.current === loadGen) {
          setIsScheduleLoading(false)
        }
      }
    })()
  }, [])

  useEffect(() => {
    selectedLocationIdRef.current = selectedLocationId
  }, [selectedLocationId])

  useEffect(() => {
    if (!selectedProfId) {
      setFortnightAnchor(null)
      return
    }
    let cancelled = false
    void getProfessionalFortnightAnchor(selectedProfId).then(res => {
      if (cancelled) return
      if ('anchor' in res) setFortnightAnchor(res.anchor)
    })
    return () => {
      cancelled = true
    }
  }, [selectedProfId])

  const persistCycleSelection = useCallback(
    async (phase: SchedulePhase, cycleWeeks: ScheduleCycleWeeks) => {
      if (!selectedProfId || selectedDay == null) return
      if (phase < 0 || cycleWeeks <= 1) return
      const dayMeta = daysRef.current.find(d => d.day_of_week === selectedDay)
      if (!dayMeta?.is_working) {
        toast.error('Ative o dia antes de configurar o ciclo de semanas.')
        return
      }
      const anchor = nextOccurrenceWeekdayYmdLocal(selectedDay)
      if (!anchor) {
        toast.error('Não foi possível definir a data base.')
        return
      }
      setQuinzenalBusy(true)
      try {
        const res = await saveProfessionalFortnightAnchor(selectedProfId, anchor)
        if (res.error) {
          toast.error(res.error)
          return
        }
        setFortnightAnchor(anchor)
        setDays(prev =>
          prev.map(d =>
            d.day_of_week === selectedDay
              ? {
                  ...d,
                  fortnight_phase: phase,
                  schedule_cycle_weeks: cycleWeeks,
                  cycle_phases: [phase],
                }
              : d,
          ),
        )
        if (dayMeta.schedule_cycle_weeks <= 1) {
          toast.success(
            cycleWeeks === 4
              ? `Mensal ativado na semana ${cyclePhaseLabel(phase)}.`
              : cycleWeeks === 3
                ? `Ciclo de 3 semanas ativado na semana ${cyclePhaseLabel(phase)}.`
                : `Quinzenal ativado na semana ${cyclePhaseLabel(phase)}.`,
          )
        } else if (cycleWeeks > dayMeta.schedule_cycle_weeks) {
          toast.success(
            `Ciclo ampliado para ${cycleWeeks} semana${cycleWeeks !== 1 ? 's' : ''} (${cyclePhasesForWeeks(cycleWeeks).map(cyclePhaseLabel).join('/')}).`,
          )
        }
      } finally {
        setQuinzenalBusy(false)
      }
    },
    [selectedProfId, selectedDay],
  )

  const handleActivateQuinzenal = useCallback(async () => {
    if (selectedDay == null) return
    const dayMeta = daysRef.current.find(d => d.day_of_week === selectedDay)
    if (!dayMeta?.is_working) return
    const phase = pickNonConflictingPhaseForDay(
      2,
      dayMeta.segments,
      otherLocationSchedules,
      selectedLocationIdRef.current,
      selectedDay,
    )
    await persistCycleSelection(phase, 2)
  }, [persistCycleSelection, selectedDay, otherLocationSchedules])

  const handleActivateMensal = useCallback(async () => {
    if (selectedDay == null) return
    const dayMeta = daysRef.current.find(d => d.day_of_week === selectedDay)
    if (!dayMeta?.is_working) return
    const phase = pickNonConflictingPhaseForDay(
      4,
      dayMeta.segments,
      otherLocationSchedules,
      selectedLocationIdRef.current,
      selectedDay,
    )
    await persistCycleSelection(phase, 4)
  }, [persistCycleSelection, selectedDay, otherLocationSchedules])

  const handleToggleCyclePhase = useCallback(
    async (phase: SchedulePhase) => {
      if (selectedDay == null || !selectedProfId) return
      const dayMeta = daysRef.current.find(d => d.day_of_week === selectedDay)
      if (!dayMeta || dayMeta.schedule_cycle_weeks <= 1) return
      if (!selectedLocationIdRef.current) return

      const current =
        dayMeta.cycle_phases?.filter(p => p >= 0).length
          ? [...dayMeta.cycle_phases.filter(p => p >= 0)]
          : dayMeta.fortnight_phase >= 0
            ? [dayMeta.fortnight_phase]
            : []

      const isAlreadySelected = current.includes(phase)
      const locId = selectedLocationIdRef.current
      const hasOtherRotatingOnDay = otherLocationSchedules.some(
        row =>
          row.location_id &&
          row.location_id !== locId &&
          row.day_of_week === selectedDay &&
          (row.schedule_cycle_weeks ?? 1) > 1 &&
          (row.fortnight_phase ?? -1) >= 0,
      )

      if (isAlreadySelected) {
        setDays(prev =>
          prev.map(d => {
            if (d.day_of_week !== selectedDay || d.schedule_cycle_weeks <= 1) return d
            const allowed = cyclePhasesForWeeks(d.schedule_cycle_weeks)
            if (!allowed.includes(phase as 0 | 1 | 2 | 3)) return d

            const prevPhases =
              d.cycle_phases?.filter(p => p >= 0).length
                ? [...d.cycle_phases.filter(p => p >= 0)]
                : d.fortnight_phase >= 0
                  ? [d.fortnight_phase]
                  : []

            if (prevPhases.includes(phase) && prevPhases.length > 1) {
              const stored: Partial<Record<SchedulePhase, ProfScheduleSegment[]>> = {
                ...(d.segments_by_phase ?? {}),
                [d.fortnight_phase]: d.segments.map(s => ({ ...s })),
              }
              const nextPhases = prevPhases.filter(p => p !== phase)
              const nextSegments = (stored[phase] ?? d.segments).map(s => ({ ...s }))
              return {
                ...d,
                cycle_phases: nextPhases,
                fortnight_phase: phase,
                segments: nextSegments,
                segments_by_phase: { ...stored, [phase]: nextSegments },
              }
            }
            return applyDayCyclePhase(d, phase)
          }),
        )
        return
      }

      const wouldConflict = phaseConflictsWithOtherLocations(
        phase,
        dayMeta.schedule_cycle_weeks,
        dayMeta.segments,
        otherLocationSchedules,
        locId,
        selectedDay,
      )
      const releasePhase = current.length === 1 ? current[0]! : null
      const conflictingLocIds = wouldConflict
        ? getPhaseConflictLocationIds(
            phase,
            dayMeta.schedule_cycle_weeks,
            dayMeta.segments,
            otherLocationSchedules,
            locId,
            selectedDay,
          )
        : []
      const canSwap =
        wouldConflict &&
        hasOtherRotatingOnDay &&
        dayMeta.schedule_cycle_weeks === 2 &&
        releasePhase != null &&
        releasePhase >= 0 &&
        conflictingLocIds.length > 0

      if (wouldConflict && !canSwap) {
        toast.error(
          `Semana ${cyclePhaseLabel(phase)} coincide com outra unidade neste dia. Escolha outra semana.`,
        )
        return
      }

      if (canSwap && releasePhase != null) {
        setQuinzenalBusy(true)
        try {
          for (const otherLocId of conflictingLocIds) {
            const otherSchedule = await getProfessionalSchedule(selectedProfId, otherLocId)
            const otherDay = otherSchedule.find(d => d.day_of_week === selectedDay)
            if (!otherDay?.is_working) continue
            const updatedOther = otherSchedule.map(d =>
              d.day_of_week === selectedDay ? applyDayCyclePhase(d, releasePhase) : d,
            )
            const otherRes = await saveProfessionalSchedule(
              selectedProfId,
              updatedOther,
              otherLocId,
            )
            if (otherRes.error) {
              toast.error('Não foi possível ajustar a outra unidade.')
              return
            }
          }

          const updatedCurrent = daysRef.current.map(d =>
            d.day_of_week === selectedDay ? applyDayCyclePhase(d, phase) : d,
          )
          setDays(updatedCurrent)
          const currentRes = await saveProfessionalSchedule(
            selectedProfId,
            updatedCurrent,
            locId,
          )
          if (currentRes.error) {
            toast.error('Não foi possível salvar esta unidade.')
            return
          }
          lastPersistedDaysRef.current = JSON.stringify(updatedCurrent)
          loadLocationSchedules(selectedProfId)
          const otherName =
            locations.find(l => l.id === conflictingLocIds[0])?.name ?? 'Outra unidade'
          toast.success(
            `Semana ${cyclePhaseLabel(phase)} nesta unidade; ${otherName} passou para semana ${cyclePhaseLabel(releasePhase)}.`,
          )
        } finally {
          setQuinzenalBusy(false)
        }
        return
      }

      setDays(prev =>
        prev.map(d => {
          if (d.day_of_week !== selectedDay || d.schedule_cycle_weeks <= 1) return d
          const allowed = cyclePhasesForWeeks(d.schedule_cycle_weeks)
          if (!allowed.includes(phase as 0 | 1 | 2 | 3)) return d

          if (hasOtherRotatingOnDay) {
            return applyDayCyclePhase(d, phase)
          }

          const stored: Partial<Record<SchedulePhase, ProfScheduleSegment[]>> = {
            ...(d.segments_by_phase ?? {}),
            [d.fortnight_phase]: d.segments.map(s => ({ ...s })),
          }
          const prevPhases =
            d.cycle_phases?.filter(p => p >= 0).length
              ? [...d.cycle_phases.filter(p => p >= 0)]
              : d.fortnight_phase >= 0
                ? [d.fortnight_phase]
                : []
          const nextPhases = [...prevPhases, phase].sort((a, b) => a - b)
          if (!stored[phase]) {
            stored[phase] = d.segments.map(s => ({ ...s }))
          }
          const nextSegments = (stored[phase] ?? d.segments).map(s => ({ ...s }))
          return {
            ...d,
            cycle_phases: nextPhases,
            fortnight_phase: phase,
            segments: nextSegments,
            segments_by_phase: { ...stored, [phase]: nextSegments },
          }
        }),
      )
    },
    [selectedDay, otherLocationSchedules, selectedProfId, locations, loadLocationSchedules],
  )

  const handleDeactivateCycle = useCallback(() => {
    if (selectedDay == null) return
    setDays(prev =>
      prev.map(d =>
        d.day_of_week === selectedDay
          ? { ...d, fortnight_phase: -1, schedule_cycle_weeks: 1 }
          : d,
      ),
    )
  }, [selectedDay])

  const handleSelectLocation = (locationId: string) => {
    if (locationId === selectedLocationId) return
    setSelectedLocationId(locationId)
    selectedLocationIdRef.current = locationId
    if (selectedProfId) loadSchedule(selectedProfId, locationId)
  }

  // Ao trocar o profissional: mantém unidade se ainda válida; senão limpa até nova escolha
  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true
      return
    }
    if (!selectedProfId) return
    const locId = selectedLocationIdRef.current
    if (!locId) {
      scheduleLoadGenRef.current += 1
      setIsScheduleLoading(false)
      const blank = emptyWeek()
      lastPersistedDaysRef.current = JSON.stringify(blank)
      setDays(blank)
      setSelectedDay(null)
      return
    }
    loadSchedule(selectedProfId, locId)
  }, [selectedProfId, loadSchedule])

  useEffect(() => {
    if (!selectedProfId) {
      setOtherLocationSchedules([])
      return
    }
    loadLocationSchedules(selectedProfId)
  }, [selectedProfId, loadLocationSchedules])

  const toggleDay = (dow: number) => {
    if (!selectedLocationId) return
    const current = days.find(d => d.day_of_week === dow)
    if (!current) return
    if (current.is_working) {
      setDays(prev =>
        prev.map(d =>
          d.day_of_week === dow
            ? { ...d, is_working: false, segments: [], fortnight_phase: -1, schedule_cycle_weeks: 1 }
            : d,
        )
      )
      if (selectedDay === dow) setSelectedDay(null)
    } else {
      setDays(prev =>
        prev.map(d =>
          d.day_of_week === dow
            ? {
                ...d,
                is_working: true,
                segments: reindexSegments([defaultSegmentTemplate(0)]),
                fortnight_phase: -1,
                schedule_cycle_weeks: 1,
              }
            : d
        )
      )
      setSelectedDay(dow)
    }
  }

  const updateSegmentField = (
    dow: number,
    segIdx: number,
    field: keyof ProfScheduleSegment,
    value: string | null
  ) => {
    if (!selectedLocationId) return
    setDays(prev =>
      prev.map(d => {
        if (d.day_of_week !== dow) return d
        const segments = d.segments.map((s, i) =>
          i === segIdx ? { ...s, [field]: value } : s
        )
        return {
          ...d,
          segments,
          segments_by_phase: {
            ...(d.segments_by_phase ?? {}),
            [d.fortnight_phase]: segments,
          },
        }
      })
    )
  }

  const addSegment = (dow: number) => {
    if (!selectedLocationId) return
    setDays(prev =>
      prev.map(d => {
        if (d.day_of_week !== dow || d.segments.length >= 6) return d
        const last = d.segments[d.segments.length - 1]!
        const lastEnd = parseMinutes(last.end_time)
        const startM = Math.max(lastEnd, 8 * 60)
        const start = minutesToHHMM(Math.min(startM, 20 * 60 - 60))
        const endM = Math.min(startM + 4 * 60, 22 * 60)
        const end = minutesToHHMM(Math.max(endM, parseMinutes(start) + 60))
        const segments = reindexSegments([
          ...d.segments,
          {
            segment_index: d.segments.length,
            start_time: start,
            end_time: end,
            break_start: null,
            break_end: null,
          },
        ])
        return {
          ...d,
          segments,
          segments_by_phase: {
            ...(d.segments_by_phase ?? {}),
            [d.fortnight_phase]: segments,
          },
        }
      })
    )
  }

  const removeSegment = (dow: number, segIdx: number) => {
    if (!selectedLocationId) return
    setDays(prev =>
      prev.map(d => {
        if (d.day_of_week !== dow || d.segments.length <= 1) return d
        const segments = d.segments.filter((_, i) => i !== segIdx)
        const reindexed = reindexSegments(segments)
        return {
          ...d,
          segments: reindexed,
          segments_by_phase: {
            ...(d.segments_by_phase ?? {}),
            [d.fortnight_phase]: reindexed,
          },
        }
      })
    )
  }

  const setLunchEnabled = (dow: number, segIdx: number, enabled: boolean) => {
    if (!selectedLocationId) return
    setDays(prev =>
      prev.map(d => {
        if (d.day_of_week !== dow) return d
        const segments = d.segments.map((s, i) =>
          i === segIdx
            ? enabled
              ? { ...s, break_start: '12:00', break_end: '13:00' }
              : { ...s, break_start: null, break_end: null }
            : s
        )
        return {
          ...d,
          segments,
          segments_by_phase: {
            ...(d.segments_by_phase ?? {}),
            [d.fortnight_phase]: segments,
          },
        }
      })
    )
  }

  const selectedProf = professionals.find(p => p.id === selectedProfId)
  const selectedDayData = selectedDay !== null ? days.find(d => d.day_of_week === selectedDay) : null
  const selectedCyclePhases = useMemo(() => {
    if (!selectedDayData || selectedDayData.schedule_cycle_weeks <= 1) return [] as SchedulePhase[]
    if (selectedDayData.cycle_phases?.length) {
      return selectedDayData.cycle_phases.filter(p => p >= 0)
    }
    return selectedDayData.fortnight_phase >= 0 ? [selectedDayData.fortnight_phase] : []
  }, [selectedDayData])
  const blockedCyclePhases = useMemo(() => {
    if (selectedDay == null || !selectedDayData || selectedDayData.schedule_cycle_weeks <= 1) {
      return new Set<SchedulePhase>()
    }
    const blocked = new Set<SchedulePhase>()
    for (const phase of cyclePhasesForWeeks(selectedDayData.schedule_cycle_weeks)) {
      if (selectedCyclePhases.includes(phase)) continue
      if (
        phaseConflictsWithOtherLocations(
          phase,
          selectedDayData.schedule_cycle_weeks,
          selectedDayData.segments,
          otherLocationSchedules,
          selectedLocationId,
          selectedDay,
        )
      ) {
        blocked.add(phase)
      }
    }
    return blocked
  }, [selectedDay, selectedDayData, selectedCyclePhases, otherLocationSchedules, selectedLocationId])
  const hasOtherRotatingScheduleOnDay = useMemo(() => {
    if (selectedDay == null || !selectedLocationId) return false
    return otherLocationSchedules.some(
      row =>
        row.location_id &&
        row.location_id !== selectedLocationId &&
        row.day_of_week === selectedDay &&
        (row.schedule_cycle_weeks ?? 1) > 1 &&
        (row.fortnight_phase ?? -1) >= 0,
    )
  }, [selectedDay, selectedLocationId, otherLocationSchedules])
  const selectedCycleReferenceDates = useMemo(() => {
    if (selectedDay == null || !selectedDayData || selectedDayData.schedule_cycle_weeks <= 1) {
      return []
    }
    return selectedCyclePhases.map(phase => {
      const ymd =
        fortnightAnchor && selectedDayData.schedule_cycle_weeks > 1
          ? cyclePhaseReferenceYmdLocal(
              selectedDay,
              phase as 0 | 1 | 2 | 3,
              selectedDayData.schedule_cycle_weeks,
              fortnightAnchor,
            )
          : cyclePhaseReferenceYmdLocal(
              selectedDay,
              phase as 0 | 1 | 2 | 3,
              selectedDayData.schedule_cycle_weeks,
            )
      return {
        phase,
        label: cyclePhaseLabel(phase),
        ymd,
        display: new Date(`${ymd}T12:00:00`).toLocaleDateString('pt-BR', {
          weekday: 'short',
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }),
      }
    })
  }, [selectedDay, selectedDayData, selectedCyclePhases, fortnightAnchor])
  const workingCount = days.filter(d => d.is_working).length
  const currentLocationId = selectedLocationId ?? null
  const locationNameById = useMemo(() => {
    const map: Record<string, string> = {}
    for (const loc of locations) map[loc.id] = loc.name
    return map
  }, [locations])

  const locationsWithSchedule = useMemo(() => {
    const configured = new Set<string>()
    for (const row of otherLocationSchedules) {
      if (row.location_id) configured.add(row.location_id)
    }
    if (
      selectedLocationId &&
      days.some((day) => day.is_working && day.segments.length > 0)
    ) {
      configured.add(selectedLocationId)
    }
    return configured
  }, [otherLocationSchedules, selectedLocationId, days])

  const filteredLocations = useMemo(() => {
    const q = locationSearch.trim().toLowerCase()
    return locations.filter((loc) => {
      if (q) {
        const haystack = `${loc.name} ${locationSecondaryLabel(loc)}`.toLowerCase()
        if (!haystack.includes(q)) return false
      }
      if (locationFilter === 'configured' && !locationsWithSchedule.has(loc.id)) return false
      return true
    })
  }, [locations, locationSearch, locationFilter, locationsWithSchedule])

  const showLocationSearch = isManageVariant ? locations.length > 3 : locations.length > 6
  const showLocationFilter = locations.length > 1
  useEffect(() => {
    daysRef.current = days
  }, [days])

  const conflictRows = useMemo(() => {
    if (!selectedLocationId || !selectedProfId) {
      return [] as Array<{
        day_of_week: number
        current_start: string
        current_end: string
        conflict_start: string
        conflict_end: string
        conflict_location_name: string
        both_weekly: boolean
      }>
    }

    const currentWorking = days.filter(d => d.is_working && d.segments.length > 0)
    const rows = otherLocationSchedules.filter(r => r.location_id && r.location_id !== currentLocationId)
    const conflicts: Array<{
      day_of_week: number
      current_start: string
      current_end: string
      conflict_start: string
      conflict_end: string
      conflict_location_name: string
      both_weekly: boolean
    }> = []

    for (const day of currentWorking) {
      const phasesHere = resolveDayCyclePhases(day)
      for (const phaseHere of phasesHere) {
        const segments =
          phaseHere >= 0 ? segmentsForDayPhase(day, phaseHere) : day.segments
        for (const seg of segments) {
          for (const row of rows) {
            if (row.day_of_week !== day.day_of_week) continue
            const phaseThere = row.fortnight_phase ?? -1
            const cycleHere = day.schedule_cycle_weeks ?? 1
            const cycleThere = row.schedule_cycle_weeks ?? 1
            if (
              !schedulePhasesConflictOnSameWeekday(
                phaseHere,
                phaseThere,
                cycleHere,
                cycleThere,
              )
            ) {
              continue
            }
            if (!hasTimeOverlap(seg.start_time, seg.end_time, row.start_time, row.end_time)) {
              continue
            }
            conflicts.push({
              day_of_week: day.day_of_week,
              current_start: seg.start_time,
              current_end: seg.end_time,
              conflict_start: row.start_time,
              conflict_end: row.end_time,
              conflict_location_name: row.location_id
                ? (locationNameById[row.location_id] ?? 'Outra unidade')
                : 'Outra unidade',
              both_weekly: phaseHere === -1 && phaseThere === -1,
            })
          }
        }
      }
    }

    return conflicts
  }, [days, otherLocationSchedules, selectedProfId, selectedLocationId, currentLocationId, locationNameById])

  useEffect(() => {
    conflictRowsRef.current = conflictRows
  }, [conflictRows])

  const intraDayScheduleErrors = useMemo(() => computeIntraDayScheduleErrors(days), [days])

  useEffect(() => {
    if (isScheduleLoading) {
      toast.dismiss('schedule-unit-conflict')
      return
    }
    if (conflictRows.length === 0) {
      toast.dismiss('schedule-unit-conflict')
      return
    }
    const hasWeeklyUnitOverlap = conflictRows.some(r => r.both_weekly)
    toast.warning('Resolva o conflito entre unidades para gravar.', {
      id: 'schedule-unit-conflict',
      description:
        conflictRows.length === 1
          ? hasWeeklyUnitOverlap
            ? 'Sobreposição semanal com outra unidade — outro local tem o mesmo horário toda semana. Ative o quinzenal neste dia, se disponível.'
            : 'Há sobreposição de horário com outra unidade.'
          : hasWeeklyUnitOverlap
            ? `${conflictRows.length} sobreposições com outras unidades. Se alguma for semanal nos dois locais, use quinzenal no dia correspondente.`
            : `${conflictRows.length} sobreposições com outras unidades.`,
      duration: Number.POSITIVE_INFINITY,
    })
  }, [conflictRows, isScheduleLoading])

  /** Salvamento automático (debounce) após qualquer alteração válida. */
  useEffect(() => {
    if (!selectedProfId || selectedLocationId == null) return
    if (isScheduleLoading) return

    const snapshot = JSON.stringify(days)
    if (snapshot === lastPersistedDaysRef.current) return

    const errs = computeIntraDayScheduleErrors(days)
    if (errs.length > 0) return

    const tid = window.setTimeout(() => {
      const latest = daysRef.current
      const latestSnap = JSON.stringify(latest)
      if (latestSnap === lastPersistedDaysRef.current) return
      if (computeIntraDayScheduleErrors(latest).length > 0) return
      if (conflictRowsRef.current.length > 0) return

      startSaveTransition(async () => {
        const res = await saveProfessionalSchedule(
          selectedProfId,
          latest,
          selectedLocationId,
        )
        if (res.error) {
          if (isManageVariant) toast.error(res.error)
          else toast.autosaveError(res.error, 'schedule')
          return
        }
        lastPersistedDaysRef.current = JSON.stringify(latest)
        if (isManageVariant) {
          toast.success('Horários salvos!')
        } else {
          toast.autosaved(undefined, 'schedule')
        }
        loadLocationSchedules(selectedProfId)
        void getProfessionalFortnightAnchor(selectedProfId).then(a => {
          if ('anchor' in a) setFortnightAnchor(a.anchor)
        })
      })
    }, 480)

    return () => window.clearTimeout(tid)
  }, [
    days,
    selectedProfId,
    selectedLocationId,
    isScheduleLoading,
    startSaveTransition,
    loadLocationSchedules,
    isManageVariant,
  ])

  return (
    <div className="w-full min-w-0">
      {!selectedProf ? (
        <div className="flex items-center justify-center bg-surface-container-lowest rounded-2xl p-16">
          <div className="text-center">
            <div className="w-16 h-16 rounded-2xl bg-primary-fixed/20 flex items-center justify-center mx-auto mb-4">
              <CalendarDays className="w-8 h-8 text-primary" />
            </div>
            <h3 className="text-lg font-bold text-on-surface mb-1 tracking-tight">
              Nenhum profissional selecionado
            </h3>
            <p className="text-sm text-on-surface-variant max-w-xs leading-relaxed">
              Selecione um profissional no menu lateral para configurar seus horários.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex w-full min-w-0 flex-col items-stretch gap-5 xl:flex-row xl:items-start">

          {/* ── Left panel: só unidades até escolher; depois profissional + unidades + status (se houver) ── */}
          <aside className="w-full xl:w-80 shrink-0 flex flex-col gap-4">
            {selectedLocationId && !isManageVariant && (
              <section className="bg-surface-container-lowest rounded-2xl border border-outline-variant/30 px-4 sm:px-6 py-5">
                <div className="flex items-center gap-3">
                  <div
                    className={[
                      'w-14 h-14 rounded-2xl shrink-0 flex items-center justify-center text-white font-bold text-lg overflow-hidden',
                      `bg-gradient-to-br ${avatarColor(selectedProf.id)}`,
                    ].join(' ')}
                  >
                    {selectedProf.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={selectedProf.avatar_url} alt={selectedProf.name} className="w-full h-full object-cover" />
                    ) : (
                      getInitials(selectedProf.name)
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-base font-bold text-on-surface truncate tracking-tight">
                      {selectedProf.name}
                    </p>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      {selectedProf.profession ?? 'Profissional'}
                    </p>
                  </div>
                </div>
              </section>
            )}

            {/* Lista de unidades — único bloco inicial; permanece para trocar de clínica */}
            {locations.length > 0 && (
              <section className="bg-surface-container-lowest rounded-2xl border border-outline-variant/30 px-4 sm:px-6 py-5">
                <p className="text-[10px] font-extrabold text-outline uppercase tracking-widest mb-1 flex items-center gap-1.5">
                  <Building2 className="w-3 h-3" aria-hidden />
                  Horários por unidade
                </p>
                <p className="text-[11px] text-on-surface-variant leading-snug mb-3">
                  {selectedLocationId
                    ? 'Unidade selecionada. Você pode trocar de clínica a qualquer momento.'
                    : 'Escolha uma clínica para abrir a configuração de horários ao lado.'}
                </p>
                {showLocationSearch ? (
                  <label className="relative mb-3 block">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-outline" aria-hidden />
                    <input
                      type="search"
                      value={locationSearch}
                      onChange={(e) => setLocationSearch(e.target.value)}
                      placeholder="Buscar unidade…"
                      className="w-full rounded-xl border border-outline-variant/35 bg-surface-container-high py-2.5 pl-9 pr-3 text-sm text-on-surface placeholder:text-outline focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
                    />
                  </label>
                ) : null}
                {showLocationFilter ? (
                  <div className="mb-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setLocationFilter('all')}
                      className={[
                        'cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors',
                        locationFilter === 'all'
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-outline-variant/35 bg-surface-container text-on-surface-variant hover:border-primary/30',
                      ].join(' ')}
                    >
                      Todas
                    </button>
                    <button
                      type="button"
                      onClick={() => setLocationFilter('configured')}
                      className={[
                        'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors',
                        locationFilter === 'configured'
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-outline-variant/35 bg-surface-container text-on-surface-variant hover:border-primary/30',
                      ].join(' ')}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                      Com horário
                      <span className="rounded-full bg-surface-container-high px-1.5 py-0.5 text-[10px] font-bold tabular-nums">
                        {locationsWithSchedule.size}
                      </span>
                    </button>
                  </div>
                ) : null}
                <div
                  className={[
                    'grid grid-cols-1 gap-2.5',
                    isManageVariant ? 'max-h-72 overflow-y-auto pr-1 sm:grid-cols-2 xl:grid-cols-1' : 'sm:grid-cols-2 xl:grid-cols-1',
                  ].join(' ')}
                >
                  {filteredLocations.length === 0 ? (
                    <p className="col-span-full rounded-xl border border-dashed border-outline-variant/40 px-3 py-4 text-center text-xs text-on-surface-variant">
                      {locationFilter === 'configured'
                        ? 'Nenhuma unidade com horário configurado.'
                        : locationSearch.trim()
                          ? `Nenhuma unidade encontrada para "${locationSearch.trim()}".`
                          : 'Nenhuma unidade encontrada.'}
                    </p>
                  ) : null}
                  {filteredLocations.map(loc => {
                    const isSel = selectedLocationId === loc.id
                    const hasSchedule = locationsWithSchedule.has(loc.id)
                    const locationSubtitle = locationSecondaryLabel(loc)
                    return (
                      <button
                        key={loc.id}
                        type="button"
                        onClick={() => handleSelectLocation(loc.id)}
                        disabled={isScheduleLoading}
                        className={[
                          'w-full flex items-center gap-3 p-3 rounded-xl text-left transition-all cursor-pointer border',
                          isSel
                            ? 'bg-primary/10 text-primary border-primary/25 ring-2 ring-primary/20'
                            : hasSchedule
                              ? 'bg-primary/[0.04] text-on-surface border-primary/20 hover:border-primary/35 hover:bg-primary/[0.07]'
                              : 'bg-surface-container-low/80 text-on-surface border-outline-variant/25 hover:border-primary/30 hover:bg-surface-container',
                        ].join(' ')}
                      >
                        <div
                          className={[
                            'relative shrink-0 w-11 h-11 rounded-xl flex items-center justify-center',
                            isSel ? 'bg-primary/15' : hasSchedule ? 'bg-primary/12' : 'bg-primary/10',
                          ].join(' ')}
                          aria-hidden
                        >
                          <MapPin
                            className={[
                              'w-5 h-5',
                              isSel || hasSchedule ? 'text-primary' : 'text-primary/90',
                            ].join(' ')}
                            strokeWidth={2}
                          />
                          {hasSchedule ? (
                            <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-on-primary ring-2 ring-surface-container-lowest">
                              <CheckCircle2 className="h-2.5 w-2.5" aria-hidden />
                            </span>
                          ) : null}
                        </div>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="block text-sm font-bold tracking-tight truncate leading-snug">
                              {loc.name}
                            </span>
                            {hasSchedule ? (
                              <span
                                className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-primary/12 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary"
                                title="Horário configurado nesta unidade"
                              >
                                <Clock className="h-3 w-3" aria-hidden />
                                Ativa
                              </span>
                            ) : null}
                          </span>
                          {locationSubtitle ? (
                            <span className="mt-0.5 block truncate text-[11px] font-medium text-on-surface-variant leading-snug">
                              {locationSubtitle}
                            </span>
                          ) : null}
                          {loc.is_main && (
                            <span className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                              <span aria-hidden>★</span> Principal
                            </span>
                          )}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </section>
            )}
          </aside>

          {/* ── Right panel: só após escolher unidade (evita card vazio ocupando espaço) ── */}
          {selectedLocationId && (
            <div className="flex-1 min-w-0 w-full">
              <section className="bg-surface-container-lowest rounded-2xl border border-outline-variant/30 p-4 sm:p-6 relative">

                {/* Loading overlay */}
                {isScheduleLoading && (
                  <div className="absolute inset-0 bg-surface/70 rounded-2xl flex items-center justify-center z-10 backdrop-blur-sm">
                    <div className="flex items-center gap-2 bg-surface-container-lowest rounded-xl px-4 py-2.5 border border-outline-variant/30">
                      <Loader2 className="w-4 h-4 animate-spin text-primary" />
                      <span className="text-sm font-medium text-on-surface-variant">Carregando...</span>
                    </div>
                  </div>
                )}

              {/* Section header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
                <div>
                  <h3 className="text-base font-bold text-on-surface tracking-tight">
                    Semana de trabalho
                  </h3>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Períodos por dia e pausa opcional. Toque no dia para ajustar horários — salvamento automático.
                  </p>
                </div>
                {workingCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold">
                    <CheckCircle2 className="w-3 h-3" />
                    {workingCount} dia{workingCount !== 1 ? 's' : ''} ativo{workingCount !== 1 ? 's' : ''}
                  </span>
                )}
              </div>

              {/* Week grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 mb-6">
                {days.map(day => {
                  const isSelected = selectedDay === day.day_of_week
                  return (
                    <div key={day.day_of_week} className="flex flex-col gap-2">
                      {/* Day card */}
                      <button
                        type="button"
                        onClick={() => {
                          if (!day.is_working) return
                          setSelectedDay(isSelected ? null : day.day_of_week)
                        }}
                        disabled={!day.is_working || isScheduleLoading || !selectedLocationId}
                        className={[
                          'flex flex-col items-center gap-1.5 px-1 py-3.5 sm:py-4 rounded-xl transition-all w-full min-h-[114px]',
                          day.is_working
                            ? isSelected
                              ? 'bg-primary text-on-primary ring-1 ring-primary/40'
                              : 'bg-surface-container-high hover:bg-primary/10 hover:text-primary text-on-surface cursor-pointer'
                            : 'bg-surface-container-low text-outline/50 cursor-default',
                        ].join(' ')}
                      >
                        <span className={[
                          'text-[11px] font-extrabold tracking-wide uppercase',
                          isSelected ? 'text-on-primary' : '',
                        ].join(' ')}>
                          {DAY_ABBR[day.day_of_week]}
                        </span>

                        {day.is_working ? (
                          <>
                            <div className={[
                              'flex items-center justify-center w-6 h-6 rounded-lg',
                              isSelected ? 'bg-on-primary/20' : 'bg-primary/15',
                            ].join(' ')}>
                              <Sun className={[
                                'w-3 h-3',
                                isSelected ? 'text-on-primary' : 'text-primary',
                              ].join(' ')} />
                            </div>
                            <div className={[
                              'text-center leading-tight max-w-full px-0.5',
                              isSelected ? 'text-on-primary/90' : 'text-on-surface-variant',
                            ].join(' ')}>
                              {day.segments.slice(0, 2).map((seg, i) => (
                                <p key={i} className="text-[9px] font-bold tabular-nums truncate">
                                  {seg.start_time}–{seg.end_time}
                                </p>
                              ))}
                              {day.segments.length > 2 && (
                                <p className="text-[8px] font-semibold opacity-80">+{day.segments.length - 2}</p>
                              )}
                              {day.schedule_cycle_weeks > 1 && day.fortnight_phase >= 0 && (
                                <p
                                  className={[
                                    'text-[8px] font-extrabold mt-0.5',
                                    isSelected ? 'text-on-primary' : 'text-amber-600 dark:text-amber-400',
                                  ].join(' ')}
                                >
                                  {scheduleCycleModeLabel(day.schedule_cycle_weeks)}{' '}
                                  {cyclePhaseLabel(day.fortnight_phase)}
                                </p>
                              )}
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="flex items-center justify-center w-6 h-6 rounded-lg bg-surface-container">
                              <Moon className="w-3 h-3 text-outline/40" />
                            </div>
                            <span className="text-[9px] font-medium text-outline/50">livre</span>
                          </>
                        )}
                      </button>

                      {/* Toggle */}
                      <button
                        type="button"
                        onClick={() => toggleDay(day.day_of_week)}
                        disabled={isScheduleLoading || !selectedLocationId}
                        aria-label={day.is_working ? `Desativar ${DAY_ABBR[day.day_of_week]}` : `Ativar ${DAY_ABBR[day.day_of_week]}`}
                        className={[
                          'relative mx-auto inline-flex h-4 w-8 shrink-0 cursor-pointer rounded-full transition-colors disabled:opacity-50',
                          day.is_working ? 'bg-primary' : 'bg-surface-container-highest',
                        ].join(' ')}
                      >
                        <span
                          className={[
                            'inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform mt-0.5',
                            day.is_working ? 'translate-x-4' : 'translate-x-0.5',
                          ].join(' ')}
                        />
                      </button>
                    </div>
                  )
                })}
              </div>

              {/* Conflito entre unidades — acima do editor do dia selecionado */}
              {conflictRows.length > 0 && (
                <div className="mb-5 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30">
                  <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 mb-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <p className="text-sm font-bold">Conflito de horários entre unidades</p>
                  </div>
                  {conflictRows.some(r => r.both_weekly) ? (
                    <div className="text-xs text-amber-800/80 dark:text-amber-200/80 mb-3 space-y-2">
                      <p>
                        Este profissional não pode atender em duas unidades ao mesmo tempo. Neste caso, o conflito é{' '}
                        <span className="font-semibold">semanal</span>: há outro local com agenda fixa no mesmo dia e
                        horário toda semana.
                      </p>
                      <p>
                        Para dividir o atendimento entre unidades sem sobreposição, ative o modo{' '}
                        <span className="font-semibold">quinzenal</span> neste dia no editor abaixo (botão &quot;Ativar
                        quinzenal&quot;), quando essa opção estiver disponível, e alinhe as semanas A e B com cada
                        unidade.
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-amber-800/80 dark:text-amber-200/80 mb-3">
                      Este profissional não pode atender em duas unidades ao mesmo tempo.
                    </p>
                  )}
                  <div className="space-y-1.5">
                    {conflictRows.map((row, idx) => (
                      <div
                        key={`${row.day_of_week}-${row.conflict_location_name}-${idx}`}
                        className="flex items-start gap-2 text-xs text-amber-900/80 dark:text-amber-200/80"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                        <span>
                          <span className="font-semibold">{DAY_FULL[row.day_of_week]}</span>
                          {': '}{row.current_start}–{row.current_end} conflita com {row.conflict_start}–{row.conflict_end} em{' '}
                          <span className="font-semibold">{row.conflict_location_name}</span>.
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Time editor — um único bloco, períodos separados por linha */}
              {selectedDayData && selectedDayData.is_working && selectedDayData.segments.length > 0 && (
                <div className="mb-8 rounded-2xl border border-outline-variant/35 bg-surface-container-low/40 px-4 py-5 sm:px-6 sm:py-6">
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-6">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-primary/12 flex items-center justify-center shrink-0">
                        <Clock className="w-5 h-5 text-primary" aria-hidden />
                      </div>
                      <div className="min-w-0">
                        <p className="text-base font-bold text-on-surface">{DAY_FULL[selectedDay!]}</p>
                        <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                          Ajuste entrada e saída. Pausa opcional (ex.: almoço) no fim de cada período.
                        </p>
                      </div>
                    </div>
                    {selectedDayData.segments.length < 6 && (
                      <button
                        type="button"
                        onClick={() => addSegment(selectedDay!)}
                        disabled={isScheduleLoading || !selectedLocationId}
                        className="inline-flex w-full sm:w-auto shrink-0 justify-center items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-primary text-on-primary hover:brightness-110 cursor-pointer disabled:opacity-50"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden />
                        Outro período
                      </button>
                    )}
                  </div>

                  <div className="mb-5 space-y-3">
                    {selectedDayData.schedule_cycle_weeks <= 1 ? (
                      <>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleActivateQuinzenal()}
                            disabled={
                              isScheduleLoading || !selectedLocationId || quinzenalBusy || !selectedProfId
                            }
                            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-100 hover:bg-amber-500/15 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {quinzenalBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden />
                            ) : null}
                            Ativar quinzenal
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleActivateMensal()}
                            disabled={
                              isScheduleLoading || !selectedLocationId || quinzenalBusy || !selectedProfId
                            }
                            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border border-violet-500/40 bg-violet-500/10 text-violet-950 dark:text-violet-100 hover:bg-violet-500/15 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {quinzenalBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden />
                            ) : null}
                            Ativar mensal
                          </button>
                        </div>
                        <p className="text-[11px] text-on-surface-variant leading-snug max-w-md">
                          <span className="font-semibold text-on-surface">Quinzenal</span> alterna a cada 2
                          semanas (A/B).{' '}
                          <span className="font-semibold text-on-surface">Mensal</span> ativa as 4 semanas
                          (A/B/C/D) de uma vez. A referência é a próxima data deste dia no calendário.
                        </p>
                      </>
                    ) : (
                      <div className="flex flex-col gap-3">
                        {selectedCycleReferenceDates.length > 0 ? (
                          <div className="space-y-2">
                            <p className="text-xs text-on-surface-variant">
                              Datas de referência das semanas selecionadas
                              <span className="ml-1 text-[10px] uppercase tracking-wide text-outline">
                                · {scheduleCycleModeLabel(selectedDayData.schedule_cycle_weeks)}
                              </span>
                            </p>
                            <ul className="flex flex-wrap gap-2">
                              {selectedCycleReferenceDates.map(({ phase, label, display }) => {
                                const isEditing = selectedDayData.fortnight_phase === phase
                                return (
                                  <li
                                    key={phase}
                                    className={[
                                      'rounded-xl border px-2.5 py-1.5 text-xs leading-snug',
                                      isEditing
                                        ? 'border-primary bg-primary/10 text-primary'
                                        : 'border-outline-variant/35 bg-surface-container-low text-on-surface-variant',
                                    ].join(' ')}
                                  >
                                    <span className="font-bold">Semana {label}</span>
                                    <span className="block sm:inline sm:ml-1.5 tabular-nums font-medium text-on-surface">
                                      {display}
                                    </span>
                                  </li>
                                )
                              })}
                            </ul>
                          </div>
                        ) : fortnightAnchor ? (
                          <p className="text-xs text-on-surface-variant">
                            Data de referência no calendário:{' '}
                            <span className="font-bold tabular-nums text-on-surface">
                              {new Date(`${fortnightAnchor}T12:00:00`).toLocaleDateString('pt-BR')}
                            </span>
                          </p>
                        ) : null}
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={handleDeactivateCycle}
                            disabled={isScheduleLoading || !selectedLocationId}
                            className="inline-flex items-center px-3 py-2 rounded-xl text-xs font-semibold border border-outline-variant/40 text-on-surface-variant hover:bg-surface-container cursor-pointer disabled:opacity-50"
                          >
                            Voltar ao semanal
                          </button>
                          <span className="text-[10px] font-bold text-outline uppercase tracking-wide mx-1">
                            ou
                          </span>
                          {cyclePhasesForWeeks(selectedDayData.schedule_cycle_weeks).map(phase => {
                            const isMarked = selectedCyclePhases.includes(phase)
                            const isEditing = selectedDayData.fortnight_phase === phase
                            const isUsedByOtherUnit = blockedCyclePhases.has(phase)
                            return (
                            <button
                              key={phase}
                              type="button"
                              onClick={() => void handleToggleCyclePhase(phase)}
                              disabled={
                                isScheduleLoading ||
                                !selectedLocationId ||
                                quinzenalBusy ||
                                !selectedProfId
                              }
                              className={[
                                'px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
                                isMarked
                                  ? 'bg-primary text-on-primary'
                                  : isUsedByOtherUnit
                                    ? 'border border-amber-500/40 bg-amber-500/10 text-amber-950 dark:text-amber-100 hover:bg-amber-500/15'
                                    : 'border border-outline-variant/35 text-on-surface-variant hover:bg-surface-container',
                                isEditing && isMarked ? 'ring-2 ring-on-primary/40 ring-offset-1 ring-offset-surface-container-lowest' : '',
                              ].join(' ')}
                              title={
                                isUsedByOtherUnit && !isMarked
                                  ? `Semana ${cyclePhaseLabel(phase)} na outra unidade — clique para trocar as semanas entre unidades`
                                  : isMarked
                                    ? isEditing
                                      ? hasOtherRotatingScheduleOnDay
                                        ? 'Semana ativa — clique na outra letra para trocar com a outra unidade'
                                        : 'Editando esta semana — clique para desmarcar (se houver outra selecionada)'
                                      : 'Clique para editar esta semana'
                                    : hasOtherRotatingScheduleOnDay
                                      ? 'Selecionar esta semana nesta unidade'
                                      : 'Clique para incluir esta semana na seleção'
                              }
                            >
                              Semana {cyclePhaseLabel(phase)}
                            </button>
                            )
                          })}
                        </div>
                        <p className="text-[11px] text-on-surface-variant">
                          {selectedDayData.schedule_cycle_weeks === 4
                            ? 'Mensal: semana A = data âncora; B/C/D = +7, +14 e +21 dias a partir dela.'
                            : selectedDayData.schedule_cycle_weeks === 3
                              ? 'Ciclo de 3 semanas: A = data âncora; B e C = +7 e +14 dias.'
                              : 'Quinzenal: semana A = data âncora; semana B = +7 dias.'}{' '}
                          Toque em várias semanas (A, B, C…) para aplicar o mesmo horário a todas de uma vez.{' '}
                          {hasOtherRotatingScheduleOnDay
                            ? 'Com outra unidade no mesmo dia, cada clínica fica em uma semana. Clique na letra amarela para trocar A↔B entre unidades.'
                            : 'A âncora do profissional é sempre a 1ª data do ciclo. Em outra unidade, a semana oposta é escolhida automaticamente ao ativar o quinzenal.'}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="divide-y divide-outline-variant/20">
                    {selectedDayData.segments.map((seg, segIdx) => {
                      const lunchOn = Boolean(seg.break_start && seg.break_end)
                      const periodOk = seg.end_time > seg.start_time
                      const durationMin =
                        periodOk
                          ? parseMinutes(seg.end_time) - parseMinutes(seg.start_time)
                          : 0
                      const h = Math.floor(durationMin / 60)
                      const m = durationMin % 60
                      const durationLabel =
                        !periodOk ? '—' : h > 0 ? `${h}h${m > 0 ? ` ${m}min` : ''}` : `${m}min`

                      return (
                        <div key={seg.segment_index} className="py-6 first:pt-0 space-y-5">
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-xs font-bold text-on-surface">
                              Período {segIdx + 1}
                            </span>
                            <div className="flex items-center gap-2">
                              {periodOk && (
                                <span className="text-xs font-bold tabular-nums text-primary bg-primary/10 px-2.5 py-1 rounded-lg">
                                  {durationLabel}
                                </span>
                              )}
                              {selectedDayData.segments.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removeSegment(selectedDay!, segIdx)}
                                  disabled={isScheduleLoading || !selectedLocationId}
                                  className="p-2 rounded-xl text-error hover:bg-error/10 cursor-pointer disabled:opacity-50"
                                  aria-label={`Remover período ${segIdx + 1}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-4 sm:gap-3 sm:items-end">
                            <div className="flex flex-col gap-1.5">
                              <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wide flex items-center gap-1.5">
                                <Sun className="w-3 h-3 text-primary" aria-hidden />
                                Entrada
                              </label>
                              <input
                                type="time"
                                value={seg.start_time}
                                onChange={e =>
                                  updateSegmentField(selectedDay!, segIdx, 'start_time', e.target.value)
                                }
                                className="w-full px-3 py-3 rounded-xl bg-surface-container-lowest border border-outline-variant/30 text-on-surface text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary/40 tabular-nums"
                              />
                            </div>

                            <div className="hidden sm:flex justify-center pb-3 text-outline-variant">
                              <span className="text-lg leading-none">→</span>
                            </div>

                            <div className="flex flex-col gap-1.5">
                              <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wide flex items-center gap-1.5">
                                <Moon className="w-3 h-3 text-primary" aria-hidden />
                                Saída
                              </label>
                              <input
                                type="time"
                                value={seg.end_time}
                                onChange={e =>
                                  updateSegmentField(selectedDay!, segIdx, 'end_time', e.target.value)
                                }
                                className="w-full px-3 py-3 rounded-xl bg-surface-container-lowest border border-outline-variant/30 text-on-surface text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary/40 tabular-nums"
                              />
                            </div>
                          </div>

                          {!periodOk && (
                            <p className="text-xs text-error font-medium flex items-center gap-1.5">
                              <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden />
                              A saída deve ser depois da entrada.
                            </p>
                          )}

                          <div className="pt-1 space-y-3">
                            <label className="flex items-center gap-3 cursor-pointer group">
                              <input
                                type="checkbox"
                                checked={lunchOn}
                                onChange={e => setLunchEnabled(selectedDay!, segIdx, e.target.checked)}
                                className="rounded border-outline-variant text-primary focus:ring-primary cursor-pointer w-4 h-4"
                              />
                              <span className="text-sm font-medium text-on-surface flex items-center gap-2">
                                <UtensilsCrossed className="w-4 h-4 text-on-surface-variant shrink-0" aria-hidden />
                                Pausa neste período (ex.: almoço)
                              </span>
                            </label>
                            {lunchOn && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:pl-7">
                                <div className="flex flex-col gap-1.5">
                                  <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wide">
                                    Início da pausa
                                  </span>
                                  <input
                                    type="time"
                                    value={seg.break_start ?? '12:00'}
                                    onChange={e =>
                                      updateSegmentField(
                                        selectedDay!,
                                        segIdx,
                                        'break_start',
                                        e.target.value,
                                      )
                                    }
                                    className="w-full px-3 py-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant/30 text-on-surface text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary/40 tabular-nums"
                                  />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                  <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wide">
                                    Fim da pausa
                                  </span>
                                  <input
                                    type="time"
                                    value={seg.break_end ?? '13:00'}
                                    onChange={e =>
                                      updateSegmentField(
                                        selectedDay!,
                                        segIdx,
                                        'break_end',
                                        e.target.value,
                                      )
                                    }
                                    className="w-full px-3 py-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant/30 text-on-surface text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary/40 tabular-nums"
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {intraDayScheduleErrors.length > 0 && (
                <div className="mb-5 p-4 rounded-2xl bg-error-container/20 border border-error-container/40 flex items-start gap-3">
                  <AlertTriangle className="w-4 h-4 text-error shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-error">Revise os horários</p>
                    <ul className="text-xs text-error/90 mt-1.5 list-disc list-inside space-y-0.5">
                      {intraDayScheduleErrors.map((msg, i) => (
                        <li key={i}>{msg}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {/* No days warning */}
              {selectedLocationId && workingCount === 0 && (
                <div className="mb-5 p-4 rounded-2xl bg-error-container/20 border border-error-container/40 flex items-start gap-3">
                  <AlertTriangle className="w-4 h-4 text-error shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-error">Nenhum dia de trabalho ativado</p>
                    <p className="text-xs text-error/80 mt-0.5">Ative pelo menos um dia usando os toggles acima.</p>
                  </div>
                </div>
              )}
              </section>
            </div>
          )}

        </div>
      )}
    </div>
  )
}
