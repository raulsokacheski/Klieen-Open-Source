/** Estado de horário do profissional para painel e setup (sem I/O). */

export type ProfessionalScheduleState = 'recurring' | 'temporary_only' | 'none'

export type OverrideWorkRow = {
  professional_id: string
  override_date: string
  location_id?: string | null
  is_day_block?: boolean
}

export type PublicOverrideContextLike = {
  overrideDatesByProfessional: Record<string, string[]>
  locationProfessionals: Record<string, string[]>
}

export function todayYmdLocal(): string {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function professionalHasRecurringSchedule(
  professionalId: string,
  scheduleRows: Array<{ professional_id: string }>,
): boolean {
  return scheduleRows.some((r) => r.professional_id === professionalId)
}

/** Temporário de trabalho futuro na data/unidade (ignora day_block). */
export function professionalHasWorkOverrideOnDate(
  professionalId: string,
  isoDate: string,
  scheduleOverrides: OverrideWorkRow[],
  locationId?: string | null,
): boolean {
  const date = isoDate.slice(0, 10)
  return scheduleOverrides.some((row) => {
    if (row.professional_id !== professionalId) return false
    if (String(row.override_date).slice(0, 10) !== date) return false
    if (row.is_day_block) return false
    if (locationId != null && row.location_id != null && row.location_id !== locationId) {
      return false
    }
    return true
  })
}

export function professionalHasFutureWorkOverrides(
  professionalId: string,
  overrideContext: PublicOverrideContextLike,
  todayYmd: string = todayYmdLocal(),
): boolean {
  const dates = overrideContext.overrideDatesByProfessional[professionalId] ?? []
  return dates.some((d) => d.slice(0, 10) >= todayYmd)
}

export function professionalHasFutureWorkOverridesFromRows(
  professionalId: string,
  overrideRows: OverrideWorkRow[],
  todayYmd: string = todayYmdLocal(),
): boolean {
  return overrideRows.some(
    (row) =>
      row.professional_id === professionalId &&
      !row.is_day_block &&
      String(row.override_date).slice(0, 10) >= todayYmd,
  )
}

export function professionalScheduleState(
  professionalId: string,
  scheduleRows: Array<{ professional_id: string }>,
  overrideContext: PublicOverrideContextLike,
): ProfessionalScheduleState {
  if (professionalHasRecurringSchedule(professionalId, scheduleRows)) {
    return 'recurring'
  }
  if (professionalHasFutureWorkOverrides(professionalId, overrideContext)) {
    return 'temporary_only'
  }
  return 'none'
}

export function professionalScheduleStateFromFlags(input: {
  hasRecurring: boolean
  hasFutureWorkOverrides: boolean
}): ProfessionalScheduleState {
  if (input.hasRecurring) return 'recurring'
  if (input.hasFutureWorkOverrides) return 'temporary_only'
  return 'none'
}

/** Profissional pode receber agendamento online (tem slot futuro via semanal ou temporário). */
export function professionalIsBookableOnline(state: ProfessionalScheduleState): boolean {
  return state === 'recurring' || state === 'temporary_only'
}

/** Informacional: tem algum horário ativo (semanal ou temporário futuro). */
export function professionalScheduleIsActive(state: ProfessionalScheduleState): boolean {
  return professionalIsBookableOnline(state)
}

/** Setup: gestão concluída quando pelo menos um profissional tem serviços vinculados. */
export function computeGestaoReadyFromServices(
  serviceRows: Array<{ professional_id: string }>,
): boolean {
  return serviceRows.length > 0
}

/** Conjunto de profissionais com horário ativo (recorrente ou temporário futuro). */
export function buildProfessionalsWithActiveSchedule(
  scheduleRows: Array<{ professional_id: string }>,
  overrideRows: OverrideWorkRow[],
  todayYmd: string = todayYmdLocal(),
): Set<string> {
  const result = new Set(scheduleRows.map((r) => r.professional_id))
  for (const row of overrideRows) {
    if (!row.is_day_block && String(row.override_date).slice(0, 10) >= todayYmd) {
      result.add(row.professional_id)
    }
  }
  return result
}

/** Conta grupos de override futuros de trabalho (não day_block). */
export function countFutureWorkOverrideGroups(
  groups: Array<{ override_date: string; is_day_block: boolean }>,
  todayYmd: string = todayYmdLocal(),
): number {
  return groups.filter(
    (g) => !g.is_day_block && String(g.override_date).slice(0, 10) >= todayYmd,
  ).length
}

export function resolveProfessionalScheduleStateFromLocalData(input: {
  recurringWorkingDays: number
  overrideGroups: Array<{ override_date: string; is_day_block: boolean }>
}): ProfessionalScheduleState {
  if (input.recurringWorkingDays > 0) return 'recurring'
  if (countFutureWorkOverrideGroups(input.overrideGroups) > 0) return 'temporary_only'
  return 'none'
}

/** Setup / checklist: profissional com serviços OU horário ativo (semanal ou temporário futuro). */
export function computeGestaoReadyForSetup(input: {
  professionalIds: string[]
  serviceRows: Array<{ professional_id: string }>
  scheduleRows: Array<{ professional_id: string }>
  overrideRows: OverrideWorkRow[]
}): boolean {
  const { professionalIds, serviceRows, scheduleRows, overrideRows } = input
  if (professionalIds.length === 0) return false

  const withServices = new Set(serviceRows.map((r) => r.professional_id))
  const withActiveSchedule = buildProfessionalsWithActiveSchedule(scheduleRows, overrideRows)

  return professionalIds.some((id) => withServices.has(id) || withActiveSchedule.has(id))
}

/** Setup estendido: serviços + (recorrente ou override futuro) — referência legada. */
export function computeGestaoReadyWithSchedule(
  scheduleRows: Array<{ professional_id: string }>,
  overrideRows: OverrideWorkRow[],
  serviceRows: Array<{ professional_id: string }>,
  todayYmd: string = todayYmdLocal(),
): boolean {
  const withServices = new Set(serviceRows.map((r) => r.professional_id))
  if (withServices.size === 0) return false

  const withRecurring = new Set(scheduleRows.map((r) => r.professional_id))
  const withOverrides = new Set(
    overrideRows
      .filter(
        (r) => !r.is_day_block && String(r.override_date).slice(0, 10) >= todayYmd,
      )
      .map((r) => r.professional_id),
  )

  for (const id of withServices) {
    if (withRecurring.has(id) || withOverrides.has(id)) return true
  }
  return false
}
