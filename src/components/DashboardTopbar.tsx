'use client'

import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Settings, Sun, Moon, Radio, QrCode, ExternalLink, Menu, X } from 'lucide-react'
import { KlieenLogo, resolveKlieenLogoHomeHref } from '@/components/brand/KlieenLogo'
import { useMobileNavOptional } from '@/components/dashboard/MobileNavContext'
import { useTheme } from '@/components/ThemeProvider'
import type { ActiveSession, BookingRequestNotification } from '@/lib/actions/booking-request'
import { AccountSelector } from '@/components/AccountSelector'
import type { BusinessOption } from '@/components/AccountSelector'
import { DashboardSearchBar } from '@/components/DashboardSearchBar'
import { NotificationBell } from '@/components/NotificationBell'
import { LinkedAccessInviteModal } from '@/components/linked-access/LinkedAccessInviteModal'
import type { ProfessionalInviteData, BusinessConnectionRequest } from '@/lib/actions/professionals'
import { PublicPageQrBlock } from '@/components/dashboard/PublicPageQrBlock'
import { WhatsAppNotificationStatusChip } from '@/components/dashboard/WhatsAppNotificationStatusChip'
import {
  LinkedProfessionalIdentityChip,
  type LinkedProfessionalIdentity,
} from '@/components/dashboard/LinkedProfessionalIdentityChip'

interface Props {
  userName: string
  userEmail: string
  businessName?: string
  businessSlug?: string
  businesses?: BusinessOption[]
  currentBusinessId?: string
  activeSession?: ActiveSession | null
  renderedAtMs?: number
  notifications?: ProfessionalInviteData[]
  connectionRequests?: BusinessConnectionRequest[]
  bookingNotifications?: BookingRequestNotification[]
  /** Profissional vinculado (convidado) — exibe foto no topo. */
  linkedProfessional?: LinkedProfessionalIdentity | null
  showAdminPanel?: boolean
  /** Exibe ícone de status WhatsApp no header. */
  showNotificationStatus?: boolean
  notificationStatusVariant?: 'owner' | 'professional'
}

function p2(n: number) { return String(n).padStart(2, '0') }

function formatElapsed(startedAt: string, nowMs: number) {
  const sec = Math.max(0, Math.floor((nowMs - new Date(startedAt).getTime()) / 1000))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  return h > 0 ? `${p2(h)}:${p2(m)}:${p2(s)}` : `${p2(m)}:${p2(s)}`
}

function ActiveBusinessIndicator({
  businessName,
  compact = false,
}: {
  businessName: string
  business?: BusinessOption
  compact?: boolean
}) {
  if (compact) {
    return (
      <div className="min-w-0 md:hidden" title={`Gerenciando ${businessName}`}>
        <p className="truncate text-xs font-semibold text-on-surface max-w-[100px] sm:max-w-[140px]">
          {businessName}
        </p>
      </div>
    )
  }

  return (
    <div
      className="flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-primary/20 bg-primary-fixed/10 px-2.5"
      title={`Gerenciando ${businessName}`}
    >
      <span className="text-[10px] font-semibold uppercase tracking-wide text-primary/90">
        Gerenciando
      </span>
      <span className="h-3 w-px shrink-0 bg-outline-variant/60" aria-hidden />
      <span className="truncate text-xs font-semibold text-on-surface max-w-[120px] lg:max-w-[160px]">
        {businessName}
      </span>
    </div>
  )
}

function ActiveSessionChip({ session, initialNowMs }: { session: ActiveSession, initialNowMs?: number }) {
  const [nowMs, setNowMs] = useState(() => initialNowMs ?? Date.now())

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])

  return (
    <Link
      href={`/p/atendimento/${session.id}`}
      className="flex items-center gap-2 pl-2.5 pr-3 py-1.5 rounded-xl bg-primary-fixed/20 dark:bg-primary-fixed/10 hover:bg-primary-fixed/30 dark:hover:bg-primary-fixed/20 transition-colors"
    >
      <span className="relative flex shrink-0">
        <span className="absolute inline-flex h-full w-full rounded-full bg-primary opacity-75 animate-ping" />
        <Radio className="relative w-3.5 h-3.5 text-primary dark:text-primary" />
      </span>
      <span className="hidden sm:block text-xs font-semibold text-primary dark:text-primary max-w-[120px] truncate leading-tight">
        {session.patient_name.split(' ')[0]}
      </span>
      <span className="text-xs font-mono font-bold text-primary-container dark:text-primary tabular-nums">
        {formatElapsed(session.session_started_at, nowMs)}
      </span>
    </Link>
  )
}

export function DashboardTopbar({ userName, userEmail, businessName, businessSlug, businesses = [], currentBusinessId, activeSession, renderedAtMs, notifications = [], connectionRequests = [], bookingNotifications = [], linkedProfessional = null, showAdminPanel = false, showNotificationStatus = false, notificationStatusVariant = 'owner' }: Props) {
  const pathname = usePathname()
  const mobileNav = useMobileNavOptional()
  const { theme, toggleTheme } = useTheme()
  const [qrOpen, setQrOpen] = useState(false)
  const [qrPortalReady, setQrPortalReady] = useState(false)

  useEffect(() => {
    setQrPortalReady(true)
  }, [])

  useEffect(() => {
    if (!qrOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setQrOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [qrOpen])

  const isDashboard = !!businessSlug
  const logoHomeHref = resolveKlieenLogoHomeHref(pathname)
  const isSettingsArea = pathname.startsWith('/settings')
  const isClientHomeArea = pathname === '/home' || pathname.startsWith('/home/')
  const showActiveBusiness = Boolean(businessName && currentBusinessId)
  const showMobileNavMenu = Boolean(
    mobileNav && (businessSlug || isSettingsArea || isClientHomeArea),
  )
  const mobileMenuBtnClass = isClientHomeArea ? 'lg:hidden' : 'md:hidden'

  const qrModal =
    qrOpen && businessSlug && qrPortalReady
      ? createPortal(
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center overscroll-contain bg-black/60 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="public-qr-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setQrOpen(false)
            }}
          >
            <div
              className="relative w-full max-w-xs rounded-3xl border border-outline-variant/50 bg-surface-container-lowest p-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setQrOpen(false)}
                className="absolute right-3 top-3 cursor-pointer rounded-xl p-1.5 text-on-surface-variant hover:bg-surface-container-high"
                aria-label="Fechar"
              >
                <X className="h-5 w-5" />
              </button>

              <h2 id="public-qr-title" className="sr-only">
                QR Code da página pública
              </h2>

              <p className="mb-3 text-center text-[10px] font-bold uppercase tracking-[0.2em] text-primary">
                KLIEEN Share
              </p>

              <PublicPageQrBlock slug={businessSlug} variant="modal" />

              <a
                href={`/${businessSlug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex min-h-[44px] w-full cursor-pointer touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-primary/25 px-3 py-2.5 text-sm font-semibold text-primary transition-colors hover:bg-primary/10"
              >
                <ExternalLink className="h-4 w-4" aria-hidden />
                Abrir página
              </a>
            </div>
          </div>,
          document.body,
        )
      : null

  // Convidado no mobile: chip+negócio juntos estouram o header — prioriza avatar; negócio fica no centro (md+) / drawer.
  const showMobileBusinessName = showActiveBusiness && businessName && !linkedProfessional

  return (
    <header className="relative z-50 flex min-h-[calc(3.5rem+env(safe-area-inset-top,0px))] shrink-0 items-center gap-2 border-b border-outline-variant/20 bg-surface px-3 glass-nav pt-[env(safe-area-inset-top,0px)] dark:bg-surface sm:gap-3 sm:px-5 max-md:pr-[max(0.75rem,env(safe-area-inset-right,0px))]">
      {/* Left — logo / identidade / negócio */}
      <div className="flex min-w-0 items-center gap-2">
        {showMobileNavMenu && (
          <button
            type="button"
            onClick={() => mobileNav!.toggle()}
            className={`${mobileMenuBtnClass} -ml-1 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container-high`}
            aria-expanded={mobileNav!.isOpen}
            aria-controls="dashboard-mobile-nav-panel"
            aria-label="Abrir menu de navegação"
          >
            <Menu className="h-5 w-5" />
          </button>
        )}
        {!(showActiveBusiness && isDashboard) && (
          <Link
            href={logoHomeHref}
            className={`flex shrink-0 items-center gap-2 ${isDashboard ? 'md:hidden' : ''}`}
          >
            <KlieenLogo variant="icon" className="h-7 w-7 shrink-0" priority />
            <span className="text-base font-bold tracking-tight text-primary dark:text-primary">KLIEEN</span>
          </Link>
        )}
        {linkedProfessional ? (
          <div
            className="md:hidden"
            title={
              businessName
                ? `${linkedProfessional.name} · ${businessName}`
                : linkedProfessional.name
            }
          >
            <LinkedProfessionalIdentityChip professional={linkedProfessional} avatarOnly />
          </div>
        ) : null}
        {showMobileBusinessName ? (
          <ActiveBusinessIndicator
            businessName={businessName}
            compact
          />
        ) : null}
      </div>

      {/* Center — profissional vinculado + negócio ativo + busca (desktop) */}
      <div className="hidden min-w-0 flex-1 items-center justify-center gap-2 px-2 md:flex">
        {linkedProfessional ? (
          <LinkedProfessionalIdentityChip professional={linkedProfessional} />
        ) : null}
        {showActiveBusiness && businessName ? (
          <ActiveBusinessIndicator businessName={businessName} />
        ) : null}
        <div className="w-full max-w-lg">
          <DashboardSearchBar />
        </div>
      </div>

      {/* Right — session chip + actions */}
      <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5 md:ml-0">
        {showNotificationStatus ? (
          <WhatsAppNotificationStatusChip variant={notificationStatusVariant} />
        ) : null}
        {activeSession && (
          <ActiveSessionChip session={activeSession} initialNowMs={renderedAtMs} />
        )}

        {/* QR Code — modal centralizado (melhor no mobile que dropdown) */}
        {businessSlug && (
          <>
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={qrOpen}
              title="QR Code da página pública"
              className="relative w-9 h-9 flex items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container-high transition-colors cursor-pointer"
            >
              <QrCode className="w-4 h-4" />
            </button>

            {qrModal}
          </>
        )}

        {/* Theme toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Modo claro' : 'Modo escuro'}
          className="relative w-9 h-9 flex items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container-high transition-colors cursor-pointer"
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4" />
          ) : (
            <Moon className="w-4 h-4" />
          )}
        </button>

        {/* Notification bell + convite em destaque */}
        <NotificationBell
          invites={notifications}
          connectionRequests={connectionRequests}
          bookingNotifications={bookingNotifications}
        />
        <LinkedAccessInviteModal invites={notifications} connectionRequests={connectionRequests} />

        {/* Settings button — desktop; no mobile (duplicado no menu da conta) */}
        <Link
          href="/settings"
          title="Configurações"
          className="hidden h-9 w-9 items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-surface-container-high sm:flex"
        >
          <Settings className="w-4 h-4" />
        </Link>

        <AccountSelector
          businesses={businesses}
          currentBusinessId={currentBusinessId}
          userName={userName}
          userEmail={userEmail}
          showAdminPanel={showAdminPanel}
        />
      </div>
    </header>
  )
}
