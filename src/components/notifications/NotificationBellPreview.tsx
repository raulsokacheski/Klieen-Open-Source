'use client'

import Link from 'next/link'
import type { LucideIcon } from 'lucide-react'
import {
  CalendarDays,
  ChevronRight,
  Link2,
  UserCheck,
} from 'lucide-react'
import type { ProfessionalInviteData, BusinessConnectionRequest } from '@/lib/actions/professionals'
import type { BookingRequestNotification } from '@/lib/actions/booking-request'

const BOOKING_PREVIEW_LIMIT = 4
const ACCESS_PREVIEW_LIMIT = 3

function formatBookingWhen(notification: BookingRequestNotification) {
  const parts: string[] = []
  if (notification.preferredDate) {
    const [y, m, d] = notification.preferredDate.split('-')
    parts.push(`${d}/${m}/${y}`)
  }
  if (notification.preferredTime) {
    parts.push(`às ${notification.preferredTime.slice(0, 5)}`)
  }
  return parts.join(' ') || 'Horário a definir'
}

function PreviewRow({
  href,
  icon: Icon,
  iconClassName,
  label,
  title,
  subtitle,
  onNavigate,
}: {
  href: string
  icon: LucideIcon
  iconClassName: string
  label: string
  title: string
  subtitle?: string | null
  onNavigate?: () => void
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      className="flex items-center gap-3 px-4 py-3 border-b border-outline-variant/15 last:border-0 hover:bg-surface-container-low transition-colors cursor-pointer group"
    >
      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconClassName}`}>
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">{label}</p>
        <p className="text-sm font-semibold text-on-surface truncate leading-tight">{title}</p>
        {subtitle ? (
          <p className="text-xs text-on-surface-variant truncate mt-0.5">{subtitle}</p>
        ) : null}
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-on-surface-variant/50 group-hover:text-primary transition-colors" />
    </Link>
  )
}

function SectionFooter({
  href,
  label,
  onNavigate,
}: {
  href: string
  label: string
  onNavigate?: () => void
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      className="flex items-center justify-center gap-1 px-4 py-2.5 text-xs font-semibold text-primary hover:bg-surface-container-low transition-colors cursor-pointer border-t border-outline-variant/15"
    >
      {label}
      <ChevronRight className="h-3.5 w-3.5" />
    </Link>
  )
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="px-4 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-on-surface-variant bg-surface-container/40">
      {children}
    </p>
  )
}

type Props = {
  bookings: BookingRequestNotification[]
  invites: ProfessionalInviteData[]
  connectionRequests: BusinessConnectionRequest[]
  showProfessionalName: boolean
  onNavigate?: () => void
}

export function NotificationBellPreview({
  bookings,
  invites,
  connectionRequests,
  showProfessionalName,
  onNavigate,
}: Props) {
  const bookingPreview = bookings.slice(0, BOOKING_PREVIEW_LIMIT)
  const bookingOverflow = bookings.length - bookingPreview.length

  const accessItems = [
    ...connectionRequests.map((item) => ({ kind: 'connection' as const, item })),
    ...invites.map((item) => ({ kind: 'invite' as const, item })),
  ]
  const accessPreview = accessItems.slice(0, ACCESS_PREVIEW_LIMIT)
  const accessOverflow = accessItems.length - accessPreview.length

  return (
    <>
      {bookings.length > 0 ? (
        <section>
          <SectionLabel>
            Agendamentos{bookings.length > 1 ? ` · ${bookings.length}` : ''}
          </SectionLabel>
          {bookingPreview.map((notification) => {
            const subtitleParts = [
              notification.serviceName,
              formatBookingWhen(notification),
              showProfessionalName && notification.professionalName
                ? notification.professionalName
                : null,
            ].filter(Boolean)

            return (
              <PreviewRow
                key={notification.id}
                href="/p/dashboard/requests"
                icon={CalendarDays}
                iconClassName={
                  notification.status === 'pending'
                    ? 'bg-error/10 text-error'
                    : 'bg-tertiary/10 text-tertiary'
                }
                label={notification.status === 'pending' ? 'Nova solicitação' : 'Aguardando retorno'}
                title={notification.patientName}
                subtitle={subtitleParts.join(' · ')}
                onNavigate={onNavigate}
              />
            )
          })}
          <SectionFooter
            href="/p/dashboard/requests"
            label={
              bookingOverflow > 0
                ? `Ver todas as solicitações (+${bookingOverflow})`
                : 'Abrir fila de solicitações'
            }
            onNavigate={onNavigate}
          />
        </section>
      ) : null}

      {accessItems.length > 0 ? (
        <section>
          <SectionLabel>
            Acesso{accessItems.length > 1 ? ` · ${accessItems.length}` : ''}
          </SectionLabel>
          {accessPreview.map((entry) => {
            if (entry.kind === 'connection') {
              const request = entry.item
              return (
                <PreviewRow
                  key={request.id}
                  href="/home"
                  icon={Link2}
                  iconClassName="bg-secondary/10 text-secondary"
                  label="Pedido de conexão"
                  title={request.businessName}
                  subtitle="Responder na página inicial"
                  onNavigate={onNavigate}
                />
              )
            }

            const invite = entry.item
            return (
              <PreviewRow
                key={invite.id}
                href="/home"
                icon={UserCheck}
                iconClassName="bg-primary/10 text-primary"
                label="Convite profissional"
                title={invite.professionalName}
                subtitle={[invite.businessName, invite.professionalSpecialty].filter(Boolean).join(' · ')}
                onNavigate={onNavigate}
              />
            )
          })}
          <SectionFooter
            href="/home"
            label={
              accessOverflow > 0
                ? `Ver todos na página inicial (+${accessOverflow})`
                : 'Responder na página inicial'
            }
            onNavigate={onNavigate}
          />
        </section>
      ) : null}
    </>
  )
}

export { BOOKING_PREVIEW_LIMIT, ACCESS_PREVIEW_LIMIT }
