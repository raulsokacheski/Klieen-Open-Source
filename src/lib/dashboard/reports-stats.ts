import type { BookingRequest } from '@/lib/actions/booking-request'
import type { ProfessionalSummary } from '@/lib/actions/professionals'
import type { BusinessProfessionalVolume } from '@/lib/actions/business-overview'
import { buildPatientUniqueKey } from '@/lib/patients/patient-identity'

export type ReportsStats = {
  todayScheduled: number
  monthScheduled: number
  pendingCount: number
  contactedCount: number
  scheduledCount: number
  doneCount: number
  cancelledCount: number
  lateCount: number
  totalPatients: number
  totalRequests: number
  conversionPct: number
  recent: BookingRequest[]
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

function monthPrefix(): string {
  return todayIso().slice(0, 7)
}

export function isInCurrentMonth(preferredDate: string | null): boolean {
  if (!preferredDate) return false
  return preferredDate.startsWith(monthPrefix())
}

/** Últimas solicitações de um profissional (ordenadas por criação, mais recentes primeiro). */
export function pickRecentRequestsForProfessional(
  requests: BookingRequest[],
  professionalId: string,
  limit = 8,
): BookingRequest[] {
  return [...requests]
    .filter((r) => r.professional_id === professionalId)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, limit)
}

export function computeReportsStats(requests: BookingRequest[]): ReportsStats {
  const today = todayIso()
  const thisMonth = monthPrefix()

  const pendingCount = requests.filter((r) => r.status === 'pending').length
  const contactedCount = requests.filter((r) => r.status === 'contacted').length
  const scheduledCount = requests.filter((r) => r.status === 'scheduled').length
  const doneCount = requests.filter((r) => r.status === 'done').length
  const cancelledCount = requests.filter((r) => r.status === 'cancelled').length
  const lateCount = requests.filter((r) => r.status === 'late').length
  const totalRequests = requests.length
  const conversionPct =
    totalRequests > 0 ? Math.round(((scheduledCount + doneCount) / totalRequests) * 100) : 0

  const recent = [...requests]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 8)

  return {
    todayScheduled: requests.filter(
      (r) => r.preferred_date === today && r.status === 'scheduled',
    ).length,
    monthScheduled: requests.filter(
      (r) => r.status === 'scheduled' && r.preferred_date?.startsWith(thisMonth),
    ).length,
    pendingCount,
    contactedCount,
    scheduledCount,
    doneCount,
    cancelledCount,
    lateCount,
    totalPatients: new Set(
      requests.map((r) => buildPatientUniqueKey(r.patient_phone, r.patient_name)),
    ).size,
    totalRequests,
    conversionPct,
    recent,
  }
}

export function computeProfessionalsByVolume(
  monthRequests: BookingRequest[],
  professionals: ProfessionalSummary[],
  limit = 5,
): BusinessProfessionalVolume[] {
  const counts = new Map<string, number>()

  for (const r of monthRequests) {
    if (!r.professional_id) continue
    if (r.status !== 'scheduled' && r.status !== 'done') continue
    counts.set(r.professional_id, (counts.get(r.professional_id) ?? 0) + 1)
  }

  const profMap = new Map(professionals.map((p) => [p.id, p]))
  const ranked: BusinessProfessionalVolume[] = []

  for (const [id, monthAppointments] of counts) {
    const prof = profMap.get(id)
    if (!prof) continue
    ranked.push({
      id,
      name: prof.name,
      specialty: prof.specialty,
      avatar_url: prof.avatar_url,
      monthAppointments,
    })
  }

  ranked.sort((a, b) => b.monthAppointments - a.monthAppointments)
  return ranked.slice(0, limit)
}
