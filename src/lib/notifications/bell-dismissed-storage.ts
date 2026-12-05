const STORAGE_KEY = 'klieen_notification_bell_dismissed_v1'

export type BellDismissedIds = {
  bookingIds: string[]
  inviteIds: string[]
  connectionIds: string[]
}

type StoredShape = {
  bookingIds: string[]
  inviteIds: string[]
  connectionIds: string[]
}

function readRaw(): StoredShape {
  if (typeof window === 'undefined') {
    return { bookingIds: [], inviteIds: [], connectionIds: [] }
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return { bookingIds: [], inviteIds: [], connectionIds: [] }
    const parsed = JSON.parse(raw) as Partial<StoredShape>
    return {
      bookingIds: Array.isArray(parsed.bookingIds) ? parsed.bookingIds : [],
      inviteIds: Array.isArray(parsed.inviteIds) ? parsed.inviteIds : [],
      connectionIds: Array.isArray(parsed.connectionIds) ? parsed.connectionIds : [],
    }
  } catch {
    return { bookingIds: [], inviteIds: [], connectionIds: [] }
  }
}

function writeRaw(next: StoredShape) {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
}

function uniqueMerge(existing: string[], incoming: string[]) {
  return [...new Set([...existing, ...incoming])]
}

export function loadBellDismissedIds(): BellDismissedIds {
  const raw = readRaw()
  return {
    bookingIds: raw.bookingIds,
    inviteIds: raw.inviteIds,
    connectionIds: raw.connectionIds,
  }
}

export function dismissBellNotifications(ids: BellDismissedIds) {
  const current = readRaw()
  writeRaw({
    bookingIds: uniqueMerge(current.bookingIds, ids.bookingIds),
    inviteIds: uniqueMerge(current.inviteIds, ids.inviteIds),
    connectionIds: uniqueMerge(current.connectionIds, ids.connectionIds),
  })
}

export function isBellNotificationDismissed(
  kind: 'booking' | 'invite' | 'connection',
  id: string,
  dismissed: BellDismissedIds,
): boolean {
  if (kind === 'booking') return dismissed.bookingIds.includes(id)
  if (kind === 'invite') return dismissed.inviteIds.includes(id)
  return dismissed.connectionIds.includes(id)
}
