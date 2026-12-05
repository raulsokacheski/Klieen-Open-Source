export type DaySheetSource = {
  id: string
  status: string
  preferred_time: string | null
  patient_name: string
  notes: string | null
  patient_convenio: string | null
  business_patient_id: string | null
  location_id: string | null
  location_name: string | null
  professional_id: string | null
  professional_name: string | null
}

export type DaySheetRow = {
  id: string
  timeLabel: string
  patientName: string
  city: string
  convenio: string
  notes: string
}

export type DaySheetPage = {
  key: string
  locationName: string
  locationCity: string | null
  professionalName: string
  rows: DaySheetRow[]
}

export type DaySheetHeading = {
  weekday: string
  dateLabel: string
}

const WEEKDAYS = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
] as const

const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
] as const

export function formatDaySheetHeading(isoDate: string): DaySheetHeading {
  const [yearText, monthText, dayText] = isoDate.split('-')
  const year = Number(yearText)
  const month = Number(monthText)
  const day = Number(dayText)
  if (!year || !month || !day) return { weekday: '', dateLabel: isoDate }
  const date = new Date(year, month - 1, day)
  return {
    weekday: WEEKDAYS[date.getDay()] ?? '',
    dateLabel: `${day} de ${MONTHS[date.getMonth()] ?? ''} de ${year}`,
  }
}

function timeLabel(time: string | null): string {
  if (!time) return '—'
  return time.slice(0, 5)
}

function timeSortKey(time: string | null): string {
  if (!time) return '99:99'
  return time.slice(0, 5)
}

export function buildDaySheetPages(input: {
  requests: DaySheetSource[]
  citiesByPatientId: Record<string, string>
  locationCityById: Record<string, string | null | undefined>
  fallbackProfessionalName: string | null
}): DaySheetPage[] {
  const active = input.requests.filter((request) => request.status !== 'cancelled')
  if (active.length === 0) {
    const professionalName = input.fallbackProfessionalName?.trim() || 'Profissional não informado'
    return [
      {
        key: 'empty',
        locationName: 'Local não informado',
        locationCity: null,
        professionalName,
        rows: [],
      },
    ]
  }

  const groups = new Map<string, { page: DaySheetPage; rows: Array<DaySheetRow & { sortKey: string }> }>()
  for (const request of active) {
    const key = `${request.professional_id ?? 'sem-profissional'}|${request.location_id ?? 'sem-local'}`
    let group = groups.get(key)
    if (!group) {
      group = {
        page: {
          key,
          locationName: request.location_name?.trim() || 'Local não informado',
          locationCity: request.location_id
            ? input.locationCityById[request.location_id]?.trim() || null
            : null,
          professionalName:
            request.professional_name?.trim() ||
            input.fallbackProfessionalName?.trim() ||
            'Profissional não informado',
          rows: [],
        },
        rows: [],
      }
      groups.set(key, group)
    }
    const patientId = request.business_patient_id
    group.rows.push({
      id: request.id,
      timeLabel: timeLabel(request.preferred_time),
      patientName: request.patient_name.trim() || 'Sem nome',
      city: patientId ? input.citiesByPatientId[patientId]?.trim() || '' : '',
      convenio: request.patient_convenio?.trim() || '',
      notes: request.notes?.trim() || '',
      sortKey: timeSortKey(request.preferred_time),
    })
  }

  const pages = [...groups.values()]
  for (const group of pages) {
    group.rows.sort(
      (a, b) => a.sortKey.localeCompare(b.sortKey) || a.patientName.localeCompare(b.patientName, 'pt-BR'),
    )
    group.page.rows = group.rows.map((row) => ({
      id: row.id,
      timeLabel: row.timeLabel,
      patientName: row.patientName,
      city: row.city,
      convenio: row.convenio,
      notes: row.notes,
    }))
  }

  pages.sort(
    (a, b) =>
      a.page.professionalName.localeCompare(b.page.professionalName, 'pt-BR') ||
      a.page.locationName.localeCompare(b.page.locationName, 'pt-BR'),
  )

  return pages.map((group) => group.page)
}
