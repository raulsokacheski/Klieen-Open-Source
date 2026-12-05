/** Intervalo visual da grade da agenda (dia/semana). */
export const AGENDA_GRID_SLOT_MINUTES = 30

export type AgendaGridSlot = { hour: number; minute: 0 | 30 }

export function slotToKey(slot: AgendaGridSlot): string {
  return `${slot.hour}:${slot.minute}`
}

export function slotStartMinutes(slot: AgendaGridSlot): number {
  return slot.hour * 60 + slot.minute
}

export function slotFromMinutes(totalMinutes: number): AgendaGridSlot {
  const clamped = Math.max(0, Math.min(23 * 60 + 30, totalMinutes))
  const hour = Math.floor(clamped / 60)
  const minute = clamped % 60 < 30 ? 0 : 30
  return { hour, minute: minute as 0 | 30 }
}

export function slotLabel(slot: AgendaGridSlot): string {
  return `${String(slot.hour).padStart(2, '0')}:${String(slot.minute).padStart(2, '0')}`
}

export function bookingTimeToSlot(preferredTime: string): AgendaGridSlot {
  const h = parseInt(preferredTime.slice(0, 2), 10)
  const m = parseInt(preferredTime.slice(3, 5), 10)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return { hour: 0, minute: 0 }
  return { hour: h, minute: (m < 30 ? 0 : 30) as 0 | 30 }
}

export const WORK_SLOTS: AgendaGridSlot[] = Array.from({ length: 48 }, (_, i) => ({
  hour: Math.floor(i / 2),
  minute: ((i % 2) * 30) as 0 | 30,
}))

export function buildVisibleSlots(bookingSlotMinutes: number[]): AgendaGridSlot[] {
  const defaultMin = 0
  const defaultMax = 23 * 60 + 30
  const extras = bookingSlotMinutes.filter((m) => m < defaultMin || m > defaultMax)
  if (extras.length === 0) return WORK_SLOTS
  const minM = Math.min(defaultMin, ...bookingSlotMinutes)
  const maxM = Math.max(defaultMax, ...bookingSlotMinutes)
  const start = Math.floor(minM / AGENDA_GRID_SLOT_MINUTES) * AGENDA_GRID_SLOT_MINUTES
  const end = Math.floor(maxM / AGENDA_GRID_SLOT_MINUTES) * AGENDA_GRID_SLOT_MINUTES
  const slots: AgendaGridSlot[] = []
  for (let m = start; m <= end; m += AGENDA_GRID_SLOT_MINUTES) {
    slots.push(slotFromMinutes(m))
  }
  return slots
}

export function findClosestSlotIndex(allSlots: AgendaGridSlot[], targetMinutes: number): number {
  if (allSlots.length === 0) return -1
  let best = 0
  let bestDist = Infinity
  for (let i = 0; i < allSlots.length; i++) {
    const dist = Math.abs(slotStartMinutes(allSlots[i]!) - targetMinutes)
    if (dist < bestDist) {
      bestDist = dist
      best = i
    }
  }
  return best
}

export function isNowInSlot(slot: AgendaGridSlot, currentHour: number, currentMinute: number): boolean {
  const now = currentHour * 60 + currentMinute
  const start = slotStartMinutes(slot)
  return now >= start && now < start + AGENDA_GRID_SLOT_MINUTES
}

export function minuteOffsetInSlot(slot: AgendaGridSlot, currentHour: number, currentMinute: number): number {
  return currentHour * 60 + currentMinute - slotStartMinutes(slot)
}

/** Horários sugeridos ao abrir bloqueio/pré-reserva a partir do slot clicado na grade. */
export function scheduleBlockDialogDefaults(slot: AgendaGridSlot): { start: string; end: string } {
  const start = slotLabel(slot)
  const endM = slotStartMinutes(slot) + AGENDA_GRID_SLOT_MINUTES
  if (endM > 23 * 60 + 55) {
    return { start: '23:30', end: '23:55' }
  }
  const endH = Math.floor(endM / 60)
  const endMin = endM % 60
  return { start, end: `${String(endH).padStart(2, '0')}:${String(endMin).padStart(2, '0')}` }
}

export function intervalTouchesSlot(startMin: number, endMin: number, slot: AgendaGridSlot): boolean {
  const rs = slotStartMinutes(slot)
  const re = rs + AGENDA_GRID_SLOT_MINUTES
  return startMin < re && endMin > rs
}
