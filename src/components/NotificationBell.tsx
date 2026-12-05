'use client'

import { useMemo, useState, useRef, useEffect, useCallback } from 'react'
import { Bell } from 'lucide-react'
import type { ProfessionalInviteData, BusinessConnectionRequest } from '@/lib/actions/professionals'
import type { BookingRequestNotification } from '@/lib/actions/booking-request'
import { useProfessionalFilter } from '@/app/(dashboard)/ProfessionalFilterContext'
import { NotificationBellPreview } from '@/components/notifications/NotificationBellPreview'
import {
  dismissBellNotifications,
  isBellNotificationDismissed,
  loadBellDismissedIds,
  type BellDismissedIds,
} from '@/lib/notifications/bell-dismissed-storage'

export function NotificationBell({
  invites: initialInvites = [],
  connectionRequests: initialConnectionRequests = [],
  bookingNotifications: initialBookingNotifications = [],
}: {
  invites?: ProfessionalInviteData[]
  connectionRequests?: BusinessConnectionRequest[]
  bookingNotifications?: BookingRequestNotification[]
}) {
  const { selectedProfId, lockedProfId, professionals, mounted } = useProfessionalFilter()
  const [open, setOpen] = useState(false)
  const [invites, setInvites] = useState(initialInvites)
  const [connectionRequests, setConnectionRequests] = useState(initialConnectionRequests)
  const [bookingNotifications, setBookingNotifications] = useState(initialBookingNotifications)
  const [dismissedIds, setDismissedIds] = useState<BellDismissedIds>(() => loadBellDismissedIds())
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setDismissedIds(loadBellDismissedIds())
  }, [])

  useEffect(() => {
    setInvites(initialInvites)
  }, [initialInvites])

  useEffect(() => {
    setConnectionRequests(initialConnectionRequests)
  }, [initialConnectionRequests])

  useEffect(() => {
    setBookingNotifications(initialBookingNotifications)
  }, [initialBookingNotifications])

  useEffect(() => {
    if (!open) return
    const handle = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [open])

  const showProfessionalName = !lockedProfId

  const scopedBookingNotifications = useMemo(() => {
    if (!mounted || lockedProfId || !selectedProfId || professionals.length <= 1) {
      return bookingNotifications
    }
    return bookingNotifications.filter(
      (item) => !item.professionalId || item.professionalId === selectedProfId,
    )
  }, [bookingNotifications, lockedProfId, mounted, professionals.length, selectedProfId])

  const visibleBookingNotifications = useMemo(
    () =>
      scopedBookingNotifications.filter(
        (item) => !isBellNotificationDismissed('booking', item.id, dismissedIds),
      ),
    [scopedBookingNotifications, dismissedIds],
  )

  const visibleInvites = useMemo(
    () => invites.filter((item) => !isBellNotificationDismissed('invite', item.id, dismissedIds)),
    [invites, dismissedIds],
  )

  const visibleConnectionRequests = useMemo(
    () =>
      connectionRequests.filter(
        (item) => !isBellNotificationDismissed('connection', item.id, dismissedIds),
      ),
    [connectionRequests, dismissedIds],
  )

  const count =
    visibleInvites.length + visibleConnectionRequests.length + visibleBookingNotifications.length

  const closePanel = () => setOpen(false)

  const handleClearNotifications = useCallback(() => {
    const nextDismissed: BellDismissedIds = {
      bookingIds: visibleBookingNotifications.map((item) => item.id),
      inviteIds: visibleInvites.map((item) => item.id),
      connectionIds: visibleConnectionRequests.map((item) => item.id),
    }
    dismissBellNotifications(nextDismissed)
    setDismissedIds(loadBellDismissedIds())
  }, [visibleBookingNotifications, visibleConnectionRequests, visibleInvites])

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        title="Notificações"
        onClick={() => setOpen((v) => !v)}
        className="relative w-9 h-9 flex items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container-high transition-colors cursor-pointer"
      >
        <Bell className="w-4 h-4" />
        {count > 0 && (
          <span className="absolute top-1 right-1 min-w-[14px] h-3.5 rounded-full bg-error dark:bg-error text-[9px] font-bold text-on-error dark:text-on-error flex items-center justify-center px-0.5 leading-none pointer-events-none">
            {count > 9 ? '9+' : count}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed left-3 right-3 top-16 z-[200] flex max-h-[min(70dvh,28rem)] flex-col overflow-hidden rounded-2xl border border-outline-variant/50 bg-surface-container-lowest shadow-xl dark:border-outline-variant/50 dark:bg-surface-container-lowest sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[22rem]">
          <div className="shrink-0 px-4 py-3 border-b border-outline-variant/20 flex items-center justify-between">
            <div className="flex items-center gap-2 min-w-0">
              <Bell className="w-4 h-4 text-on-surface-variant shrink-0" />
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-on-surface">Notificações</h3>
                {count > 0 ? (
                  <p className="text-[11px] text-on-surface-variant truncate">
                    Toque para abrir a página completa
                  </p>
                ) : null}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {count > 0 ? (
                <>
                  <button
                    type="button"
                    onClick={handleClearNotifications}
                    className="cursor-pointer rounded-lg px-2 py-1 text-xs font-semibold text-primary transition-colors hover:bg-primary/10"
                  >
                    Limpar
                  </button>
                  <span className="text-xs font-semibold text-on-surface-variant bg-surface-container px-2 py-0.5 rounded-full">
                    {count > 9 ? '9+' : count}
                  </span>
                </>
              ) : null}
            </div>
          </div>

          {count === 0 ? (
            <div className="px-4 py-10 flex flex-col items-center gap-2 text-center">
              <Bell className="w-7 h-7 text-on-surface-variant/40" />
              <p className="text-sm text-on-surface-variant">
                Nenhuma notificação no momento.
              </p>
            </div>
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              <NotificationBellPreview
                bookings={visibleBookingNotifications}
                invites={visibleInvites}
                connectionRequests={visibleConnectionRequests}
                showProfessionalName={showProfessionalName}
                onNavigate={closePanel}
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
