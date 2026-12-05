'use client'

import { useMemo, useState, useTransition } from 'react'
import {
  deleteProfessionalScheduleOverrideGroup,
  saveProfessionalScheduleOverride,
  type ScheduleOverrideDayGroup,
  type ScheduleOverrideSegmentInput,
  type ScheduleOverrideBlockedWindowInput,
} from '@/lib/actions/schedule-overrides'
import type { Location } from '@/lib/actions/locations'
import type { ProfessionalServiceLink } from '@/lib/actions/professionals'
import type { ServiceItem } from '@/app/(dashboard)/p/dashboard/my-services/MyServicesClient'
import { isServiceAvailableAtLocation } from '@/lib/booking/service-location-scope'
import { isProfessionalLinkedToServiceAtLocation } from '@/lib/booking/effective-services'
import { MultiDatePicker } from '@/components/scheduling/MultiDatePicker'
import Link from 'next/link'
import {
  CalendarPlus,
  Loader2,
  MapPin,
  Trash2,
  Clock,
  Sun,
  Moon,
  UtensilsCrossed,
  Plus,
  XCircle,
  Ban,
  Route,
  Lock,
  AlertCircle,
  BriefcaseBusiness,
  ArrowRight,
} from 'lucide-react'
import { toast } from '@/lib/toast'
import { ProfessionalFieldError } from '@/app/(b-dashboard)/b/dashboard/professionals/ProfessionalFieldError'
import {
  PROFESSIONAL_MANAGE_FIELD_IDS,
  useProfessionalManageFormErrorFeedback,
} from '@/app/(b-dashboard)/b/dashboard/professionals/professional-manage-form-error-feedback'

type Props = {
  professionalId: string
  locations: Location[]
  initialGroups: ScheduleOverrideDayGroup[]
  allServices: ServiceItem[]
  serviceLinks: ProfessionalServiceLink[]
  onOpenServicesTab?: () => void
}

function todayISO() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function parseMinutes(value: string): number {
  const [h, m] = value.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return -1
  return h * 60 + m
}

function minutesToHHMM(total: number): string {
  const h = Math.floor(total / 60)
  const m = total % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

function defaultSegment(): ScheduleOverrideSegmentInput {
  return { start_time: '08:00', end_time: '17:00', break_start: null, break_end: null, blocked_windows: [] }
}

function formatBlockedWindow(w: ScheduleOverrideBlockedWindowInput): string {
  const label = w.label?.trim()
  return label ? `${w.start_time}–${w.end_time} (${label})` : `${w.start_time}–${w.end_time}`
}

function formatSegmentRange(seg: ScheduleOverrideSegmentInput): string {
  const base = `${seg.start_time}–${seg.end_time}`
  const parts: string[] = []
  if (seg.break_start && seg.break_end) {
    parts.push(`pausa ${seg.break_start}–${seg.break_end}`)
  }
  for (const block of seg.blocked_windows ?? []) {
    parts.push(`bloqueio ${formatBlockedWindow(block)}`)
  }
  if (parts.length === 0) return base
  return `${base} (${parts.join('; ')})`
}

export function ProfessionalTemporaryScheduleClient({
  professionalId,
  locations,
  initialGroups,
  allServices,
  serviceLinks,
  onOpenServicesTab,
}: Props) {
  const [groups, setGroups] = useState(initialGroups)
  const [locationId, setLocationId] = useState(locations[0]?.id ?? '')
  const [selectedDates, setSelectedDates] = useState<string[]>([])
  const [note, setNote] = useState('')
  const [scheduleMode, setScheduleMode] = useState<'work' | 'block_day'>('work')
  const [onlyThisSchedule, setOnlyThisSchedule] = useState(true)
  const [segments, setSegments] = useState<ScheduleOverrideSegmentInput[]>([defaultSegment()])
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const { fieldErrors, generalError, clearFieldError, clearFormErrors } =
    useProfessionalManageFormErrorFeedback({ formError })

  const locationNameById = useMemo(() => {
    const m: Record<string, string> = {}
    for (const loc of locations) m[loc.id] = loc.name
    return m
  }, [locations])

  const linkRows = useMemo(
    () =>
      serviceLinks.map(l => ({
        professional_id: professionalId,
        service_id: l.serviceId,
        location_id: l.locationId,
      })),
    [serviceLinks, professionalId],
  )

  const catalogAtLocation = useMemo(() => {
    if (!locationId) return []
    return allServices.filter(s => s.is_active && isServiceAvailableAtLocation(s, locationId))
  }, [allServices, locationId])

  const enabledAtLocation = useMemo(
    () =>
      catalogAtLocation.filter(s =>
        isProfessionalLinkedToServiceAtLocation(professionalId, s.id, locationId, linkRows),
      ).length,
    [catalogAtLocation, professionalId, locationId, linkRows],
  )

  const needsCatalogServices = Boolean(locationId) && catalogAtLocation.length === 0
  const needsProfessionalServices =
    Boolean(locationId) && catalogAtLocation.length > 0 && enabledAtLocation === 0
  const blocksSaveForServices =
    scheduleMode === 'work' && (needsCatalogServices || needsProfessionalServices)
  const showServicesWarning = blocksSaveForServices
  const selectedLocationName = locationNameById[locationId] ?? 'esta unidade'

  function updateSegmentField(
    segIdx: number,
    field: keyof ScheduleOverrideSegmentInput,
    value: string | null,
  ) {
    setSegments(prev =>
      prev.map((s, i) => (i === segIdx ? { ...s, [field]: value } : s)),
    )
  }

  function setLunchEnabled(segIdx: number, enabled: boolean) {
    setSegments(prev =>
      prev.map((s, i) =>
        i === segIdx
          ? enabled
            ? { ...s, break_start: '12:00', break_end: '13:00' }
            : { ...s, break_start: null, break_end: null }
          : s,
      ),
    )
  }

  function addBlockedWindow(segIdx: number) {
    setSegments(prev =>
      prev.map((s, i) => {
        if (i !== segIdx) return s
        const windows = [...(s.blocked_windows ?? [])]
        if (windows.length >= 4) return s
        windows.push({ start_time: '10:00', end_time: '11:00', label: 'Deslocamento' })
        return { ...s, blocked_windows: windows }
      }),
    )
  }

  function updateBlockedWindow(
    segIdx: number,
    blockIdx: number,
    field: keyof ScheduleOverrideBlockedWindowInput,
    value: string | null,
  ) {
    setSegments(prev =>
      prev.map((s, i) => {
        if (i !== segIdx) return s
        const windows = [...(s.blocked_windows ?? [])]
        const cur = windows[blockIdx]
        if (!cur) return s
        windows[blockIdx] = { ...cur, [field]: value }
        return { ...s, blocked_windows: windows }
      }),
    )
  }

  function removeBlockedWindow(segIdx: number, blockIdx: number) {
    setSegments(prev =>
      prev.map((s, i) => {
        if (i !== segIdx) return s
        return { ...s, blocked_windows: (s.blocked_windows ?? []).filter((_, j) => j !== blockIdx) }
      }),
    )
  }

  function addSegment() {
    setSegments(prev => {
      if (prev.length >= 6) return prev
      const last = prev[prev.length - 1]!
      const lastEnd = parseMinutes(last.end_time)
      const startM = Math.max(lastEnd, 8 * 60)
      const start = minutesToHHMM(Math.min(startM, 20 * 60 - 60))
      const endM = Math.min(startM + 4 * 60, 22 * 60)
      const end = minutesToHHMM(Math.max(endM, parseMinutes(start) + 60))
      return [...prev, { start_time: start, end_time: end, break_start: null, break_end: null, blocked_windows: [] }]
    })
  }

  function removeSegment(segIdx: number) {
    setSegments(prev => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== segIdx)))
  }

  function handleSave() {
    clearFormErrors()
    if (!locationId) {
      setFormError('Selecione uma unidade.')
      return
    }
    if (selectedDates.length === 0) {
      setFormError('Selecione ao menos uma data no calendário.')
      return
    }
    if (blocksSaveForServices) {
      setFormError(
        needsCatalogServices
          ? `Configure um serviço para ${selectedLocationName} antes de salvar.`
          : `Habilite serviços para este profissional em ${selectedLocationName} na aba Serviços.`,
      )
      return
    }
    setFormError(null)
    startTransition(async () => {
      const res = await saveProfessionalScheduleOverride({
        professionalId,
        locationId,
        overrideDates: selectedDates,
        segments,
        note: note.trim() || null,
        isDayBlock: scheduleMode === 'block_day',
        onlyThisSchedule: scheduleMode === 'work' ? onlyThisSchedule : false,
      })
      if ('error' in res) {
        setFormError(res.error)
        return
      }
      toast.success(
        scheduleMode === 'block_day' ? 'Atividades suspensas.' : 'Atendimento temporário salvo.',
      )
      setSelectedDates([])
      setNote('')
      setScheduleMode('work')
      setOnlyThisSchedule(true)
      setSegments([defaultSegment()])
      const { getProfessionalScheduleOverrides } = await import('@/lib/actions/schedule-overrides')
      const refreshed = await getProfessionalScheduleOverrides(professionalId, { from: todayISO() })
      if ('groups' in refreshed) setGroups(refreshed.groups)
    })
  }

  function handleDelete(group: ScheduleOverrideDayGroup) {
    startTransition(async () => {
      const res = await deleteProfessionalScheduleOverrideGroup({
        professionalId,
        locationId: group.location_id,
        overrideDate: group.override_date,
      })
      if ('error' in res) {
        toast.error(res.error)
        return
      }
      setGroups(prev =>
        prev.filter(
          g => !(g.override_date === group.override_date && g.location_id === group.location_id),
        ),
      )
      toast.success('Atendimento temporário removido.')
    })
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-on-surface-variant leading-relaxed">
        Cadastre datas específicas em que este profissional atende em uma unidade e horário pontuais.
        O temporário prevalece sobre a agenda recorrente no site de agendamento.
      </p>

      <div className="rounded-2xl border border-outline-variant/35 bg-surface-container-low/40 p-4 sm:p-5 space-y-5">
        <h3 className="text-sm font-bold text-on-surface flex items-center gap-2">
          <CalendarPlus className="h-4 w-4 text-primary" aria-hidden />
          Novo atendimento temporário
        </h3>

        {generalError ? (
          <div
            data-prof-manage-error-banner
            className="rounded-xl border border-error/30 bg-error-container/20 px-3 py-2 text-xs text-error"
          >
            {generalError}
          </div>
        ) : null}

        <label className="block space-y-1.5" htmlFor={PROFESSIONAL_MANAGE_FIELD_IDS.tempLocation}>
          <span className="text-xs font-semibold text-on-surface-variant">Unidade</span>
          <select
            id={PROFESSIONAL_MANAGE_FIELD_IDS.tempLocation}
            value={locationId}
            onChange={e => {
              setLocationId(e.target.value)
              clearFieldError(PROFESSIONAL_MANAGE_FIELD_IDS.tempLocation)
              setFormError(null)
            }}
            className="w-full rounded-xl border border-outline-variant/40 bg-surface-container-high px-3 py-2.5 text-sm cursor-pointer"
            aria-invalid={!!fieldErrors[PROFESSIONAL_MANAGE_FIELD_IDS.tempLocation]}
          >
            {locations.map(loc => (
              <option key={loc.id} value={loc.id}>
                {loc.name}
              </option>
            ))}
          </select>
          <ProfessionalFieldError message={fieldErrors[PROFESSIONAL_MANAGE_FIELD_IDS.tempLocation]} />
        </label>

        {showServicesWarning ? (
          <div
            className="rounded-xl border border-amber-500/35 bg-amber-500/[0.08] px-4 py-3.5 text-sm text-amber-950 dark:text-amber-100"
            role="status"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
              <div className="min-w-0 space-y-2">
                {needsCatalogServices ? (
                  <>
                    <p className="font-semibold text-on-surface">
                      Nenhum serviço disponível em {selectedLocationName}
                    </p>
                    <p className="text-xs leading-relaxed text-on-surface-variant">
                      Para o agendamento online funcionar nesta unidade, cadastre ou vincule ao menos um serviço a ela no catálogo.
                    </p>
                    <Link
                      href="/b/dashboard/services"
                      className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                    >
                      <BriefcaseBusiness className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      Ir para Serviços do negócio
                      <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    </Link>
                  </>
                ) : (
                  <>
                    <p className="font-semibold text-on-surface">
                      Profissional sem serviços em {selectedLocationName}
                    </p>
                    <p className="text-xs leading-relaxed text-on-surface-variant">
                      Há serviços no catálogo para esta unidade, mas este profissional ainda não os habilitou. Configure na aba Serviços antes de publicar atendimentos temporários.
                    </p>
                    {onOpenServicesTab ? (
                      <button
                        type="button"
                        onClick={onOpenServicesTab}
                        className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                      >
                        <BriefcaseBusiness className="h-3.5 w-3.5 shrink-0" aria-hidden />
                        Abrir aba Serviços
                        <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      </button>
                    ) : null}
                  </>
                )}
              </div>
            </div>
          </div>
        ) : null}

        <div className="space-y-2">
          <span className="text-xs font-semibold text-on-surface-variant">Tipo</span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setScheduleMode('work')}
              className={`rounded-xl border px-3 py-3 text-left text-sm cursor-pointer transition-colors ${
                scheduleMode === 'work'
                  ? 'border-primary bg-primary/10 text-on-surface font-semibold'
                  : 'border-outline-variant/40 bg-surface-container-high text-on-surface-variant hover:border-primary/40'
              }`}
            >
              <span className="flex items-center gap-2">
                <Clock className="h-4 w-4 shrink-0" aria-hidden />
                Atendimento temporário
              </span>
              <span className="block text-xs font-normal mt-1 opacity-80">
                Horários pontuais nesta unidade na(s) data(s) escolhida(s).
              </span>
            </button>
            <button
              type="button"
              onClick={() => setScheduleMode('block_day')}
              className={`rounded-xl border px-3 py-3 text-left text-sm cursor-pointer transition-colors ${
                scheduleMode === 'block_day'
                  ? 'border-error/50 bg-error/10 text-on-surface font-semibold'
                  : 'border-outline-variant/40 bg-surface-container-high text-on-surface-variant hover:border-error/30'
              }`}
            >
              <span className="flex items-center gap-2">
                <Ban className="h-4 w-4 shrink-0 text-error" aria-hidden />
                Suspender atividades
              </span>
              <span className="block text-xs font-normal mt-1 opacity-80">
                Profissional indisponível na agenda recorrente nesta(s) data(s), em todas as unidades.
              </span>
            </button>
          </div>
        </div>

        <div className="space-y-2" id={PROFESSIONAL_MANAGE_FIELD_IDS.tempDates}>
          <span className="text-xs font-semibold text-on-surface-variant">Datas</span>
          <MultiDatePicker
            value={selectedDates}
            onChange={dates => {
              setSelectedDates(dates)
              clearFieldError(PROFESSIONAL_MANAGE_FIELD_IDS.tempDates)
              setFormError(null)
            }}
            minDate={todayISO()}
          />
          <ProfessionalFieldError message={fieldErrors[PROFESSIONAL_MANAGE_FIELD_IDS.tempDates]} />
        </div>

        {scheduleMode === 'work' ? (
        <>
          <div className="rounded-2xl border border-primary/25 bg-primary/[0.05] p-4">
            <label className="flex items-start gap-3 cursor-pointer group">
              <input
                type="checkbox"
                checked={onlyThisSchedule}
                onChange={e => setOnlyThisSchedule(e.target.checked)}
                className="mt-0.5 rounded border-outline-variant text-primary focus:ring-primary cursor-pointer w-4 h-4 shrink-0"
              />
              <span className="min-w-0">
                <span className="text-sm font-semibold text-on-surface flex items-center gap-2">
                  <Lock className="w-4 h-4 text-primary shrink-0" aria-hidden />
                  Atender somente neste horário
                </span>
                <span className="block text-xs text-on-surface-variant mt-1 leading-relaxed">
                  Bloqueia automaticamente o restante do dia na agenda recorrente (nesta e em outras unidades).
                  Ex.: temporário das 10h às 12h — o profissional não atende o que seria recorrente antes, depois ou em outro local.
                </span>
              </span>
            </label>
          </div>

        <div className="rounded-2xl border border-outline-variant/30 bg-surface-container-lowest p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-on-surface">Horários</p>
              <p className="text-xs text-on-surface-variant mt-1">
                Ajuste entrada e saída. Pausa opcional (ex.: almoço) em cada período.
              </p>
            </div>
            {segments.length < 6 && (
              <button
                type="button"
                onClick={addSegment}
                disabled={pending}
                className="inline-flex w-full sm:w-auto shrink-0 justify-center items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-primary text-on-primary hover:brightness-110 cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden />
                Outro período
              </button>
            )}
          </div>

          <div className="divide-y divide-outline-variant/20">
            {segments.map((seg, segIdx) => {
              const lunchOn = Boolean(seg.break_start && seg.break_end)
              const periodOk = seg.end_time > seg.start_time
              const durationMin =
                periodOk ? parseMinutes(seg.end_time) - parseMinutes(seg.start_time) : 0
              const h = Math.floor(durationMin / 60)
              const m = durationMin % 60
              const durationLabel =
                !periodOk ? '—' : h > 0 ? `${h}h${m > 0 ? ` ${m}min` : ''}` : `${m}min`

              return (
                <div key={segIdx} className="py-6 first:pt-0 space-y-5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-bold text-on-surface">Período {segIdx + 1}</span>
                    <div className="flex items-center gap-2">
                      {periodOk && (
                        <span className="text-xs font-bold tabular-nums text-primary bg-primary/10 px-2.5 py-1 rounded-lg">
                          {durationLabel}
                        </span>
                      )}
                      {segments.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeSegment(segIdx)}
                          disabled={pending}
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
                        onChange={e => updateSegmentField(segIdx, 'start_time', e.target.value)}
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
                        onChange={e => updateSegmentField(segIdx, 'end_time', e.target.value)}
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
                        onChange={e => setLunchEnabled(segIdx, e.target.checked)}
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
                            onChange={e => updateSegmentField(segIdx, 'break_start', e.target.value)}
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
                            onChange={e => updateSegmentField(segIdx, 'break_end', e.target.value)}
                            className="w-full px-3 py-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant/30 text-on-surface text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary/40 tabular-nums"
                          />
                        </div>
                      </div>
                    )}

                    <div className="pt-2 space-y-3 sm:pl-0">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <span className="text-sm font-medium text-on-surface flex items-center gap-2">
                          <Route className="w-4 h-4 text-on-surface-variant shrink-0" aria-hidden />
                          Bloqueios de horário (ex.: deslocamento)
                        </span>
                        {(seg.blocked_windows?.length ?? 0) < 4 && (
                          <button
                            type="button"
                            onClick={() => addBlockedWindow(segIdx)}
                            disabled={pending}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline cursor-pointer disabled:opacity-50"
                          >
                            <Plus className="w-3.5 h-3.5" aria-hidden />
                            Adicionar bloqueio
                          </button>
                        )}
                      </div>
                      {(seg.blocked_windows?.length ?? 0) === 0 ? (
                        <p className="text-xs text-on-surface-variant">
                          Nenhum bloqueio extra. Use para deslocamento ou compromissos pontuais dentro do período.
                        </p>
                      ) : (
                        <ul className="space-y-2">
                          {(seg.blocked_windows ?? []).map((block, blockIdx) => (
                            <li
                              key={blockIdx}
                              className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1fr_auto] gap-2 items-end rounded-xl border border-outline-variant/25 bg-surface-container-low/50 p-3"
                            >
                              <div className="flex flex-col gap-1">
                                <span className="text-[10px] font-bold text-on-surface-variant uppercase">Início</span>
                                <input
                                  type="time"
                                  value={block.start_time}
                                  onChange={e => updateBlockedWindow(segIdx, blockIdx, 'start_time', e.target.value)}
                                  className="w-full px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant/30 text-sm font-bold tabular-nums"
                                />
                              </div>
                              <div className="flex flex-col gap-1">
                                <span className="text-[10px] font-bold text-on-surface-variant uppercase">Fim</span>
                                <input
                                  type="time"
                                  value={block.end_time}
                                  onChange={e => updateBlockedWindow(segIdx, blockIdx, 'end_time', e.target.value)}
                                  className="w-full px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant/30 text-sm font-bold tabular-nums"
                                />
                              </div>
                              <div className="flex flex-col gap-1">
                                <span className="text-[10px] font-bold text-on-surface-variant uppercase">Motivo</span>
                                <input
                                  type="text"
                                  value={block.label ?? ''}
                                  placeholder="Deslocamento"
                                  onChange={e => updateBlockedWindow(segIdx, blockIdx, 'label', e.target.value || null)}
                                  className="w-full px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant/30 text-sm"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => removeBlockedWindow(segIdx, blockIdx)}
                                disabled={pending}
                                className="p-2 rounded-xl text-error hover:bg-error/10 cursor-pointer disabled:opacity-50 justify-self-end"
                                aria-label="Remover bloqueio"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
        </>
        ) : (
          <div className="rounded-2xl border border-error/25 bg-error/[0.04] p-4 text-sm text-on-surface-variant leading-relaxed">
            O profissional ficará indisponível na agenda recorrente em todas as unidades nas datas selecionadas.
            Não haverá horários para agendamento nessas datas (salvo outro temporário de atendimento cadastrado).
          </div>
        )}

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-on-surface-variant">Observação (opcional)</span>
          <input
            type="text"
            value={note}
            onChange={e => setNote(e.target.value)}
            className="w-full rounded-xl border border-outline-variant/40 bg-surface-container-high px-3 py-2.5 text-sm"
          />
        </label>

        <button
          type="button"
          onClick={handleSave}
          disabled={pending || !locationId || blocksSaveForServices}
          title={
            blocksSaveForServices
              ? needsCatalogServices
                ? 'Cadastre um serviço vinculado a esta unidade'
                : 'Habilite serviços para este profissional nesta unidade'
              : undefined
          }
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {scheduleMode === 'block_day' ? 'Suspender atividades' : 'Salvar temporário'}
        </button>
      </div>

      <div className="space-y-3">
        <h3 className="text-sm font-bold text-on-surface">Próximos atendimentos temporários</h3>
        {groups.length === 0 ? (
          <p className="text-sm text-on-surface-variant rounded-xl border border-dashed border-outline-variant/40 px-4 py-6 text-center">
            Nenhum atendimento temporário cadastrado.
          </p>
        ) : (
          <ul className="space-y-2">
            {groups.map(group => (
              <li
                key={`${group.override_date}-${group.location_id}`}
                className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border px-4 py-3 ${
                  group.is_day_block
                    ? 'border-error/30 bg-error/[0.06]'
                    : 'border-violet-500/25 bg-violet-500/[0.06]'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-on-surface">
                    {new Date(`${group.override_date}T12:00:00`).toLocaleDateString('pt-BR', {
                      weekday: 'long',
                      day: '2-digit',
                      month: 'long',
                      year: 'numeric',
                    })}
                  </p>
                  <p className="text-xs text-on-surface-variant flex items-center gap-1 mt-0.5">
                    <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    {locationNameById[group.location_id] ?? 'Unidade'}
                  </p>
                  <p className="text-xs text-on-surface-variant flex items-center gap-1 mt-1">
                    {group.is_day_block ? (
                      <>
                        <Ban className="h-3.5 w-3.5 shrink-0 text-error" aria-hidden />
                        Atividades suspensas (sem atendimento)
                      </>
                    ) : (
                      <>
                        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden />
                        {group.segments.map(s => formatSegmentRange(s)).join(' · ')}
                        {group.only_this_schedule ? (
                          <span className="ml-1 text-primary font-medium">· somente este horário</span>
                        ) : null}
                      </>
                    )}
                  </p>
                  {group.note ? (
                    <p className="text-[11px] text-outline mt-1">{group.note}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(group)}
                  disabled={pending}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-error/30 px-3 py-2 text-xs font-semibold text-error hover:bg-error/10 disabled:opacity-50 shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  Remover
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
