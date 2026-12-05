'use client'

import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  MessageCircle,
  Server,
  Smartphone,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react'
import { getBusinessNotificationDeliveryStatus } from '@/lib/actions/integrations'

const POLL_MS = 30_000
const INTEGRATION_HREF = '/b/dashboard/integration'

type StatusSnapshot = {
  mode: 'own' | 'klieen'
  deliveryActive: boolean
  whatsAppConnected: boolean
  serviceAvailable: boolean
  connectedPhoneDisplay: string | null
}

type Tone = 'ok' | 'warn' | 'off'
type RowState = 'ok' | 'warn' | 'off'

type StatusRow = {
  icon: typeof Wifi
  label: string
  value: string
  state: RowState
}

function buildStatusRows(status: StatusSnapshot): StatusRow[] {
  return [
    {
      icon: MessageCircle,
      label: 'Modo de envio',
      value: status.mode === 'own' ? 'Meu WhatsApp' : 'Notificações KLIEEN',
      state: 'ok',
    },
    {
      icon: Smartphone,
      label: status.mode === 'own' ? 'Seu WhatsApp' : 'Canal KLIEEN',
      value: status.whatsAppConnected
        ? status.connectedPhoneDisplay ?? 'Conectado'
        : 'Desconectado',
      state: status.whatsAppConnected ? 'ok' : 'warn',
    },
    {
      icon: Server,
      label: 'Servidor',
      value: status.serviceAvailable ? 'Online' : 'Fora do ar',
      state: status.serviceAvailable ? 'ok' : 'off',
    },
  ]
}

function resolveOwnerPresentation(status: StatusSnapshot): {
  tone: Tone
  headline: string
  summary: string
  tip?: string
} {
  if (!status.serviceAvailable) {
    return {
      tone: 'off',
      headline: 'Serviço indisponível no momento',
      summary:
        'O servidor de integração WhatsApp está fora do ar. Não é problema na sua conexão — aguarde a normalização do serviço.',
      tip: 'Nada a fazer agora. Se persistir por horas, contate o suporte KLIEEN.',
    }
  }

  if (status.mode === 'own' && !status.whatsAppConnected) {
    return {
      tone: 'warn',
      headline: 'WhatsApp desconectado',
      summary: 'Seu WhatsApp está desconectado — pacientes não recebem mensagens automáticas no momento.',
      tip: 'Abra Integrações e reconecte pelo QR code — leva menos de 1 minuto.',
    }
  }

  if (!status.deliveryActive) {
    return {
      tone: 'warn',
      headline: 'Envio pausado',
      summary:
        status.mode === 'own'
          ? 'Seu WhatsApp ainda não está pronto para enviar mensagens.'
          : 'O canal KLIEEN não está ativo para o seu negócio.',
      tip: 'Revise a conexão na página de integração WhatsApp.',
    }
  }

  return {
    tone: 'ok',
    headline: 'Tudo certo por aqui',
    summary:
      status.mode === 'own'
        ? status.connectedPhoneDisplay
          ? `Pacientes recebem mensagens do número ${status.connectedPhoneDisplay}.`
          : 'Seu WhatsApp está conectado e enviando notificações.'
        : 'Lembretes e confirmações saem pelo canal oficial KLIEEN.',
  }
}

function resolveProfessionalPresentation(status: StatusSnapshot): {
  tone: Tone
  badge: string
  summary: string
  footnote?: string
  envio: string
  canalLabel: string
  canalPhone: string | null
} {
  const canalLabel = status.mode === 'own' ? 'WhatsApp do consultório' : 'Canal KLIEEN'
  const canalPhone = status.mode === 'own' ? status.connectedPhoneDisplay : null

  if (!status.serviceAvailable) {
    return {
      tone: 'off',
      badge: 'Serviço indisponível',
      summary: 'O servidor de integração WhatsApp está fora do ar no momento.',
      footnote:
        'Não é algo para corrigir no consultório. Aguarde a normalização do serviço pela plataforma.',
      envio: 'Aguardando servidor',
      canalLabel: 'Verificação pausada',
      canalPhone: null,
    }
  }

  if (!status.deliveryActive) {
    return {
      tone: 'warn',
      badge: 'Atenção',
      summary:
        status.mode === 'own'
          ? 'O WhatsApp do consultório está desconectado. Pacientes podem deixar de receber avisos automáticos.'
          : 'O canal de mensagens do negócio não está ativo.',
      envio: 'Pausado',
      canalLabel,
      canalPhone,
    }
  }

  return {
    tone: 'ok',
    badge: 'Ativo',
    summary: 'Lembretes e confirmações estão sendo enviados normalmente.',
    envio: 'Ativo',
    canalLabel,
    canalPhone,
  }
}

const toneTheme = {
  ok: {
    gradient: 'from-[#25D366]/25 via-[#128C7E]/10 to-transparent',
    ring: 'ring-green-500/25',
    heroBg: 'bg-green-500/15 text-green-700 dark:text-green-300',
    heroIcon: CheckCircle2,
    dot: 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.65)]',
    btnRing: 'hover:ring-green-500/20',
    badge: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-200',
  },
  warn: {
    gradient: 'from-amber-400/25 via-amber-500/10 to-transparent',
    ring: 'ring-amber-500/30',
    heroBg: 'bg-amber-500/15 text-amber-800 dark:text-amber-200',
    heroIcon: AlertCircle,
    dot: 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.65)] motion-safe:animate-pulse',
    btnRing: 'hover:ring-amber-500/25',
    badge: 'bg-amber-100 text-amber-900 dark:bg-amber-900/30 dark:text-amber-100',
  },
  off: {
    gradient: 'from-outline/20 via-outline/5 to-transparent',
    ring: 'ring-outline/25',
    heroBg: 'bg-surface-container-high text-on-surface-variant',
    heroIcon: WifiOff,
    dot: 'bg-outline',
    btnRing: 'hover:ring-outline/20',
    badge: 'bg-surface-container-high text-on-surface-variant',
  },
} as const

const rowStateClasses: Record<RowState, string> = {
  ok: 'border-green-200/70 bg-green-50/80 text-green-800 dark:border-green-800/50 dark:bg-green-900/20 dark:text-green-200',
  warn: 'border-amber-200/80 bg-amber-50/90 text-amber-900 dark:border-amber-800/50 dark:bg-amber-900/20 dark:text-amber-100',
  off: 'border-outline-variant/40 bg-surface-container-high/60 text-on-surface-variant',
}

function StatusChecklist({ rows }: { rows: StatusRow[] }) {
  return (
    <ul className="space-y-2">
      {rows.map((row) => {
        const Icon = row.icon
        const StateIcon = row.state === 'ok' ? Wifi : WifiOff
        return (
          <li
            key={row.label}
            className={[
              'flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors',
              rowStateClasses[row.state],
            ].join(' ')}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/50 dark:bg-black/15">
              <Icon className="h-4 w-4 opacity-80" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-wider opacity-70">{row.label}</p>
              <p className="truncate text-sm font-semibold">{row.value}</p>
            </div>
            <StateIcon className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
          </li>
        )
      })}
    </ul>
  )
}

function ProfessionalStatusModal({
  open,
  onClose,
  loading,
  presentation,
}: {
  open: boolean
  onClose: () => void
  loading: boolean
  presentation: ReturnType<typeof resolveProfessionalPresentation> | null
}) {
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  if (!open || !mounted) return null

  const tone: Tone = presentation?.tone ?? 'off'
  const theme = toneTheme[tone]

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center overscroll-contain bg-black/35 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wa-status-pro-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className="relative w-full max-w-[21rem] rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-4 shadow-xl sm:max-w-[22rem]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-2 top-2 cursor-pointer rounded-lg p-1.5 text-on-surface-variant hover:bg-surface-container-high"
          aria-label="Fechar"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2.5 pr-6">
          <MessageCircle className="h-5 w-5 shrink-0 text-[#25D366]" aria-hidden />
          <h2 id="wa-status-pro-title" className="text-sm font-bold text-on-surface">
            Notificações WhatsApp
          </h2>
        </div>

        {loading && !presentation ? (
          <p className="mt-4 text-xs text-on-surface-variant inline-flex items-center gap-2">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Verificando...
          </p>
        ) : presentation ? (
          <>
            <span
              className={[
                'mt-3 inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold',
                theme.badge,
              ].join(' ')}
            >
              {presentation.badge}
            </span>
            <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">{presentation.summary}</p>
            {presentation.footnote ? (
              <p className="mt-2 rounded-lg bg-surface-container-high/60 px-2.5 py-2 text-[11px] leading-relaxed text-on-surface-variant">
                {presentation.footnote}
              </p>
            ) : null}
            <dl className="mt-4 space-y-3 border-t border-outline-variant/25 pt-3 text-xs">
              <div>
                <dt className="text-on-surface-variant">Envio</dt>
                <dd className="mt-0.5 font-semibold text-on-surface">{presentation.envio}</dd>
              </div>
              <div>
                <dt className="text-on-surface-variant">Canal</dt>
                <dd className="mt-0.5 font-semibold text-on-surface">{presentation.canalLabel}</dd>
                {presentation.canalPhone ? (
                  <dd className="mt-0.5 tabular-nums text-on-surface-variant">{presentation.canalPhone}</dd>
                ) : null}
              </div>
            </dl>
          </>
        ) : null}
      </div>
    </div>,
    document.body,
  )
}

function OwnerStatusModal({
  open,
  onClose,
  loading,
  presentation,
  rows,
  theme,
  HeroIcon,
}: {
  open: boolean
  onClose: () => void
  loading: boolean
  presentation: ReturnType<typeof resolveOwnerPresentation> | null
  rows: StatusRow[]
  theme: (typeof toneTheme)[Tone]
  HeroIcon: typeof CheckCircle2
}) {
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  if (!open || !mounted) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center overscroll-contain bg-black/45 p-4 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wa-status-pop-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className="relative w-full max-w-[22rem] overflow-hidden rounded-3xl border border-outline-variant/40 bg-surface-container-lowest shadow-[0_20px_60px_rgba(0,80,97,0.18)] dark:shadow-[0_20px_60px_rgba(0,0,0,0.45)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={`h-24 bg-gradient-to-b ${theme.gradient}`} aria-hidden />

        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 z-10 cursor-pointer rounded-xl p-1.5 text-on-surface-variant hover:bg-surface-container-high/80"
          aria-label="Fechar"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="-mt-12 px-5 pb-5 pt-0">
          <div className="flex flex-col items-center text-center">
            <span
              className={[
                'flex h-16 w-16 items-center justify-center rounded-2xl ring-4 ring-surface-container-lowest',
                theme.heroBg,
                theme.ring,
              ].join(' ')}
            >
              {loading && !presentation ? (
                <Loader2 className="h-7 w-7 animate-spin" aria-hidden />
              ) : (
                <HeroIcon className="h-8 w-8" aria-hidden />
              )}
            </span>

            <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[#128C7E] dark:text-[#25D366]">
              WhatsApp · Notificações
            </p>
            <h2 id="wa-status-pop-title" className="mt-1 text-lg font-extrabold tracking-tight text-on-surface">
              {loading && !presentation ? 'Verificando…' : presentation?.headline}
            </h2>
            {presentation ? (
              <p className="mt-1.5 max-w-[18rem] text-sm leading-relaxed text-on-surface-variant">
                {presentation.summary}
              </p>
            ) : null}
          </div>

          {!loading && presentation ? (
            <div className="mt-5">
              <StatusChecklist rows={rows} />
              {presentation.tip ? (
                <p className="mt-3 rounded-xl border border-dashed border-outline-variant/50 bg-surface-container-high/40 px-3 py-2.5 text-xs leading-relaxed text-on-surface-variant">
                  <span className="font-semibold text-on-surface">Dica: </span>
                  {presentation.tip}
                </p>
              ) : null}
            </div>
          ) : null}

          <Link
            href={INTEGRATION_HREF}
            onClick={onClose}
            className="mt-5 flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary transition hover:bg-primary/90 touch-manipulation"
          >
            Ir para integração WhatsApp
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </div>
    </div>,
    document.body,
  )
}

export function WhatsAppNotificationStatusChip({
  variant = 'owner',
}: {
  variant?: 'owner' | 'professional'
}) {
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState<StatusSnapshot | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    const result = await getBusinessNotificationDeliveryStatus()
    if ('success' in result && result.success) {
      setStatus({
        mode: result.mode,
        deliveryActive: result.deliveryActive,
        whatsAppConnected: result.whatsAppConnected,
        serviceAvailable: result.serviceAvailable,
        connectedPhoneDisplay: result.connectedPhoneDisplay,
      })
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    void refresh()
    const id = window.setInterval(() => {
      void refresh()
    }, POLL_MS)
    return () => window.clearInterval(id)
  }, [refresh])

  useEffect(() => {
    if (!open) return
    void refresh()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, refresh])

  const ownerPresentation = status ? resolveOwnerPresentation(status) : null
  const proPresentation = status ? resolveProfessionalPresentation(status) : null
  const tone: Tone =
    (variant === 'professional' ? proPresentation?.tone : ownerPresentation?.tone) ?? 'off'
  const theme = toneTheme[tone]
  const HeroIcon = theme.heroIcon
  const rows = status ? buildStatusRows(status) : []

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Status das notificações WhatsApp"
        aria-haspopup="dialog"
        aria-expanded={open}
        className={[
          'relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl transition-all',
          'text-on-surface-variant hover:bg-surface-container-high',
          tone === 'warn' ? 'ring-1 ring-amber-500/30' : '',
          tone === 'ok' ? 'hover:ring-1 hover:ring-green-500/25' : '',
          theme.btnRing,
        ].join(' ')}
      >
        {loading && !status ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        ) : (
          <>
            <MessageCircle
              className={`h-[1.125rem] w-[1.125rem] ${
                tone === 'ok'
                  ? 'text-[#25D366]'
                  : tone === 'warn'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-on-surface-variant'
              }`}
              aria-hidden
            />
            <span
              className={`absolute bottom-1 right-1 h-2 w-2 rounded-full ring-2 ring-surface-container-lowest ${theme.dot}`}
              aria-hidden
            />
          </>
        )}
        <span className="sr-only">Status das notificações WhatsApp</span>
      </button>

      {variant === 'professional' ? (
        <ProfessionalStatusModal
          open={open}
          onClose={() => setOpen(false)}
          loading={loading}
          presentation={proPresentation}
        />
      ) : (
        <OwnerStatusModal
          open={open}
          onClose={() => setOpen(false)}
          loading={loading}
          presentation={ownerPresentation}
          rows={rows}
          theme={theme}
          HeroIcon={HeroIcon}
        />
      )}
    </>
  )
}
