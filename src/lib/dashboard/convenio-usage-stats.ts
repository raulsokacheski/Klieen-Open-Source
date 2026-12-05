import type { BookingRequest } from '@/lib/actions/booking-request'
import type { ProfessionalSummary } from '@/lib/actions/professionals'
import { isInCurrentMonth } from '@/lib/dashboard/reports-stats'

export type ConvenioUsageRow = {
  key: string
  label: string
  count: number
}

export type ConvenioUsageStats = {
  rows: ConvenioUsageRow[]
  totalDoneWithConvenio: number
  totalDoneWithoutConvenio: number
}

export type ConvenioUsageByProfessional = {
  professionalId: string
  professionalName: string
  rows: ConvenioUsageRow[]
  totalDoneWithConvenio: number
}

function normalizeConvenioKey(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR')
}

function isDoneInCurrentMonth(request: BookingRequest): boolean {
  return request.status === 'done' && isInCurrentMonth(request.preferred_date)
}

type GroupAccumulator = {
  labelCounts: Map<string, number>
  count: number
}

function buildRowsFromGroups(groups: Map<string, GroupAccumulator>): ConvenioUsageRow[] {
  const rows: ConvenioUsageRow[] = []

  for (const [key, group] of groups) {
    let label = key
    let maxLabelCount = 0
    for (const [candidate, candidateCount] of group.labelCounts) {
      if (candidateCount > maxLabelCount) {
        maxLabelCount = candidateCount
        label = candidate
      }
    }
    rows.push({ key, label, count: group.count })
  }

  rows.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'pt-BR'))
  return rows
}

function addConvenioToGroup(
  groups: Map<string, GroupAccumulator>,
  rawConvenio: string,
): void {
  const trimmed = rawConvenio.trim()
  if (!trimmed) return

  const key = normalizeConvenioKey(trimmed)
  const existing = groups.get(key) ?? { labelCounts: new Map<string, number>(), count: 0 }
  existing.count += 1
  existing.labelCounts.set(trimmed, (existing.labelCounts.get(trimmed) ?? 0) + 1)
  groups.set(key, existing)
}

export function computeConvenioUsageStats(
  requests: BookingRequest[],
  professionalId?: string | null,
): ConvenioUsageStats {
  const groups = new Map<string, GroupAccumulator>()
  let totalDoneWithConvenio = 0
  let totalDoneWithoutConvenio = 0

  for (const request of requests) {
    if (!isDoneInCurrentMonth(request)) continue
    if (professionalId && request.professional_id !== professionalId) continue

    const convenio = request.patient_convenio?.trim() ?? ''
    if (convenio) {
      totalDoneWithConvenio += 1
      addConvenioToGroup(groups, convenio)
    } else {
      totalDoneWithoutConvenio += 1
    }
  }

  return {
    rows: buildRowsFromGroups(groups),
    totalDoneWithConvenio,
    totalDoneWithoutConvenio,
  }
}

export function computeConvenioUsageByProfessional(
  requests: BookingRequest[],
  professionals: ProfessionalSummary[],
): ConvenioUsageByProfessional[] {
  const byProfessional = new Map<string, Map<string, GroupAccumulator>>()
  const nameById = new Map(professionals.map((p) => [p.id, p.name]))

  for (const request of requests) {
    if (!isDoneInCurrentMonth(request)) continue
    if (!request.professional_id) continue

    const convenio = request.patient_convenio?.trim() ?? ''
    if (!convenio) continue

    const profId = request.professional_id
    const groups = byProfessional.get(profId) ?? new Map<string, GroupAccumulator>()
    addConvenioToGroup(groups, convenio)
    byProfessional.set(profId, groups)
  }

  const result: ConvenioUsageByProfessional[] = []

  for (const [professionalId, groups] of byProfessional) {
    const rows = buildRowsFromGroups(groups)
    const totalDoneWithConvenio = rows.reduce((acc, row) => acc + row.count, 0)
    if (totalDoneWithConvenio === 0) continue

    result.push({
      professionalId,
      professionalName:
        nameById.get(professionalId) ??
        requests.find((r) => r.professional_id === professionalId)?.professional_name?.trim() ??
        'Profissional',
      rows,
      totalDoneWithConvenio,
    })
  }

  result.sort(
    (a, b) =>
      b.totalDoneWithConvenio - a.totalDoneWithConvenio ||
      a.professionalName.localeCompare(b.professionalName, 'pt-BR'),
  )

  return result
}
