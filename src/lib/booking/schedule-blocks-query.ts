/**
 * Queries `business_schedule_blocks` into minute intervals for slot generation / conflict checks.
 * Scope rules mirror location/professional resolution used for bookings.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { MinuteInterval } from './slot-generation'

function timeToMinsHm(t: string | unknown): number {
  const s = String(t ?? '').slice(0, 8)
  const [h, m] = s.split(':').map(Number)
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0)
}

export function appliesToLocation(blockLocationId: string | null | undefined, requestedLocationId: string | undefined | null): boolean {
  if (!requestedLocationId) return blockLocationId == null
  return blockLocationId == null || blockLocationId === requestedLocationId
}

/**
 * Bloqueios são sempre por profissional (um bloqueio = um único vínculo em `business_professionals`).
 * Não há escopo global: linhas legacy com `professional_id` nulo deixam de afetar a grade até corrigidas.
 */
export function appliesToProfessional(blockProfessionalId: string | null | undefined, requestedProfessionalId: string | undefined | null): boolean {
  if (!requestedProfessionalId || !blockProfessionalId) return false
  return blockProfessionalId === requestedProfessionalId
}

export type ScheduleBlockRow = {
  start_time: string
  end_time: string
  location_id?: string | null
  professional_id?: string | null
}

/** Converts DB rows to minute intervals after filtering by requested scope. */
export function scheduleBlocksToIntervals(
  rows: ScheduleBlockRow[] | null | undefined,
  locationId?: string | null,
  professionalId?: string | null,
): MinuteInterval[] {
  const out: MinuteInterval[] = []
  for (const r of rows ?? []) {
    if (!appliesToLocation(r.location_id ?? null, locationId ?? null)) continue
    if (!appliesToProfessional(r.professional_id ?? null, professionalId ?? null)) continue
    const start = timeToMinsHm(r.start_time)
    const end = timeToMinsHm(r.end_time)
    if (end > start) out.push({ start, end })
  }
  return out
}

/** True if [slotStart, slotEnd) overlaps any block interval on the filtered list (usually after scheduleBlocksToIntervals). */
export function intervalOverlapsAnyBlock(
  slotStart: number,
  slotEnd: number,
  blockIntervals: MinuteInterval[],
): boolean {
  return blockIntervals.some((b) => slotStart < b.end && b.start < slotEnd)
}

export async function fetchScheduleBlockIntervals(
  supabase: SupabaseClient,
  opts: {
    businessId: string
    date: string
    locationId?: string | null
    professionalId?: string | null
  },
): Promise<MinuteInterval[]> {
  const { data } = await supabase
    .from('business_schedule_blocks')
    .select('start_time, end_time, location_id, professional_id')
    .eq('business_id', opts.businessId)
    .eq('blocked_date', opts.date)

  return scheduleBlocksToIntervals(data as ScheduleBlockRow[] | null, opts.locationId, opts.professionalId)
}

/** Whether the half-open scheduling interval [slotStart, slotEnd) overlaps an ad-hoc blocked range. */
export async function isPreferredTimeBlockedByScheduleBlocks(
  supabase: SupabaseClient,
  params: {
    businessId: string
    preferredDate: string
    slotStart: number
    slotEnd: number
    locationId?: string | null
    professionalId?: string | null
  },
): Promise<boolean> {
  const intervals = await fetchScheduleBlockIntervals(supabase, {
    businessId: params.businessId,
    date: params.preferredDate,
    locationId: params.locationId,
    professionalId: params.professionalId,
  })
  return intervalOverlapsAnyBlock(params.slotStart, params.slotEnd, intervals)
}
