'use client'

import { useTransition, useState, useEffect, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import {
  MessageCircle,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Send,
  Wifi,
  WifiOff,
  QrCode,
  Unplug,
  X,
  ShieldAlert,
} from 'lucide-react'
import {
  saveEvolutionWhatsAppPreferences,
  sendWhatsAppTestMessage,
  startEvolutionPairing,
  refreshEvolutionQr,
  getEvolutionConnectionStatus,
  getKlieenNativeServerStatus,
  disconnectManagedEvolution,
  type EvolutionIntegrationRow,
  type IntegrationFormState,
} from '@/lib/actions/integrations'
import type { WhatsAppSecurityBlockedPayload } from '@/lib/messaging/whatsapp-security-shared'
import { WHATSAPP_SECURITY_ORIENTATION_BULLETS, whatsAppSecurityBlockedCopy } from '@/lib/messaging/whatsapp-security-shared'
import { useEvolutionServiceAvailability } from './IntegrationServiceUnavailableGate'
import { PlanProSectionBadge } from '@/components/plans/PlanProSectionBadge'

const CONSENT_PHRASE = 'concordo com os termos'

function normalizeConsentInput(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ')
}

// ── Props ──────────────────────────────────────────────────────────────────

interface Props {
  initial: EvolutionIntegrationRow | null
  /** WhatsApp do consultório pareado na Evolution (servidor). */
  initialClientConnected: boolean
  managedAvailable: boolean
  /** Plano Pro+ — conectar WhatsApp próprio via Evolution. */
  canUseOwnEvolution?: boolean
}

function ModeRadio({
  id,
  name,
  checked,
  onChange,
  title,
  description,
  disabled = false,
  badge,
}: {
  id: string
  name: string
  checked: boolean
  onChange: () => void
  title: string
  description: string
  disabled?: boolean
  badge?: React.ReactNode
}) {
  return (
    <label
      htmlFor={id}
      className={[
        'flex gap-3 rounded-2xl border p-3.5 sm:p-4 transition touch-manipulation',
        disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
        checked
          ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
          : 'border-outline-variant/40 bg-surface-container-lowest hover:bg-surface-container-high/50 active:bg-surface-container-high/70',
      ].join(' ')}
    >
      <input
        id={id}
        type="radio"
        name={name}
        checked={checked}
        onChange={onChange}
        disabled={disabled}
        className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-primary disabled:cursor-not-allowed"
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-on-surface flex items-center gap-2 flex-wrap">
          {title}
          {badge}
        </p>
        <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">{description}</p>
      </div>
    </label>
  )
}

function WhatsAppTermsModal({
  open,
  consentInput,
  onConsentInputChange,
  onClose,
  onContinue,
  canContinue,
}: {
  open: boolean
  consentInput: string
  onConsentInputChange: (v: string) => void
  onClose: () => void
  onContinue: () => void
  canContinue: boolean
}) {
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center p-0 sm:p-4 bg-black/50 backdrop-blur-sm overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wa-terms-title"
    >
      <div className="relative w-full sm:max-w-lg max-h-[min(92dvh,720px)] sm:max-h-[min(90dvh,720px)] rounded-t-3xl sm:rounded-3xl border border-outline-variant/50 border-b-0 sm:border-b bg-surface-container-lowest shadow-xl flex flex-col pb-[env(safe-area-inset-bottom,0px)]">
        <div className="flex items-center justify-between gap-3 px-4 py-4 sm:px-5 border-b border-outline-variant/30 shrink-0">
          <h2 id="wa-terms-title" className="text-base font-bold text-on-surface pr-8">
            Termos e recomendações de uso
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 p-1.5 rounded-xl text-on-surface-variant hover:bg-surface-container-high cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 py-4 sm:px-5 overflow-y-auto flex-1 min-h-0 text-xs text-on-surface-variant space-y-4 leading-relaxed [-webkit-overflow-scrolling:touch]">
          <p className="font-semibold text-on-surface">
            Por favor, só prossiga após ter realizado a leitura!
          </p>
          <p>
            Breve resumo de informações importantes; em caso de dúvidas, fale com nosso suporte pelo chat
            ao lado.
          </p>
          <p>
            A API de envio de mensagens utilizada pela KLIEEN não é a API oficial do WhatsApp e opera de
            forma independente da WhatsApp Inc., seguindo as mesmas condições de uso. Não utilizamos o
            envio para SPAM ou disparos em massa. Ao autorizar uma conexão (lendo o QR code para conectar
            o WhatsApp), você concorda que teremos acesso às mensagens enviadas e recebidas, além de
            credenciais necessárias para manter a conexão ativa.
          </p>
          <p>
            O número de WhatsApp conectado é exclusivo, próprio e de sua responsabilidade. A KLIEEN não
            vende nem empresta número para utilização do serviço.
          </p>
          <p>
            A KLIEEN não se responsabiliza por bloqueio ou banimento, parcial ou definitivo, do número
            utilizado. Essas medidas podem ocorrer sem aviso prévio pelo próprio WhatsApp — inclusive sem
            prática de SPAM — em muitos casos por denúncias ou bloqueio pelo destinatário.
          </p>
          <p className="font-semibold text-on-surface">Evitando bloqueio e banimento</p>
          <ul className="list-disc pl-4 space-y-1">
            <li>Não conectar número com conta recém-criada; prefira conta com pelo menos 3 meses de uso.</li>
            <li>Para números novos, movimente a conta em grupos e conversas antes de integrar.</li>
            <li>Não conectar WhatsApp criado com número virtual; use chip físico.</li>
            <li>Use um número exclusivo (ou aceitando risco de banimento) para notificações automáticas.</li>
            <li>Peça aos pacientes que salvem o número utilizado.</li>
            <li>Ative autenticação em duas etapas no WhatsApp no celular.</li>
            <li>Respeite o direito de não receber mensagens automáticas; interrompa quando solicitado.</li>
            <li>Mantenha interação humana quando possível.</li>
            <li>Personalize textos no painel com nome da loja e do paciente quando disponível.</li>
          </ul>
          <p className="font-semibold text-on-surface">Responsabilidades na conexão</p>
          <p>
            A conexão ocorre após leitura do QR code. Embora busquemos estabilidade, a queda de conexão
            pode ocorrer; cabe a você refazer a leitura do QR se o vínculo não voltar sozinho.
          </p>
          <p>
            Não é obrigatório manter esta página aberta nem o celular em uma rede específica, mas verifique
            periodicamente o status da conexão.
          </p>
          <p>
            Recomendamos limpar com frequência o histórico antigo de mensagens no WhatsApp do celular:
            histórico muito grande pode prejudicar sincronização e o envio das notificações.
          </p>
          <p className="text-[11px] text-outline">Última atualização deste texto: janeiro de 2026.</p>
        </div>

        <div className="px-4 py-4 sm:px-5 border-t border-outline-variant/30 bg-surface-container-low/40 shrink-0 space-y-3">
          <label htmlFor="wa-consent-input" className="block text-xs font-semibold text-on-surface">
            Para consentir e seguir, digite a frase abaixo:
          </label>
          <input
            id="wa-consent-input"
            type="text"
            value={consentInput}
            onChange={(e) => onConsentInputChange(e.target.value)}
            autoComplete="off"
            placeholder={CONSENT_PHRASE}
            className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-surface-container-high text-on-surface text-base sm:text-sm placeholder:text-outline/50 focus:outline-none focus:ring-2 focus:ring-primary border border-outline-variant/30 focus:border-primary transition touch-manipulation"
          />
          <div className="rounded-xl border border-primary/30 bg-primary/10 px-3 py-2">
            <p className="text-[11px] font-semibold text-primary">Digite exatamente esta frase:</p>
            <p className="text-xs font-mono font-bold text-on-surface mt-1">{CONSENT_PHRASE}</p>
          </div>
          <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-outline-variant text-on-surface text-sm font-semibold hover:bg-surface-container-high cursor-pointer touch-manipulation"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!canContinue}
              onClick={onContinue}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer touch-manipulation"
            >
              Continuar
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function WhatsAppSecurityBlockedModal({
  open,
  blocked,
  onClose,
}: {
  open: boolean
  blocked: WhatsAppSecurityBlockedPayload | null
  onClose: () => void
}) {
  if (!open || !blocked) return null

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center p-0 sm:p-4 bg-black/50 backdrop-blur-sm overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wa-security-blocked-title"
    >
      <div className="relative w-full sm:max-w-lg max-h-[min(92dvh,720px)] sm:max-h-[min(90dvh,720px)] rounded-t-3xl sm:rounded-3xl border border-outline-variant/50 border-b-0 sm:border-b bg-surface-container-lowest shadow-xl flex flex-col pb-[env(safe-area-inset-bottom,0px)]">
        <div className="flex items-center justify-between gap-3 px-4 py-4 sm:px-5 border-b border-outline-variant/30 shrink-0">
          <div className="flex items-center gap-2 pr-8 min-w-0">
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0" aria-hidden />
            <h2 id="wa-security-blocked-title" className="text-base font-bold text-on-surface">
              {blocked.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 p-1.5 rounded-xl text-on-surface-variant hover:bg-surface-container-high cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 py-4 sm:px-5 overflow-y-auto flex-1 min-h-0 text-sm text-on-surface-variant space-y-4 leading-relaxed [-webkit-overflow-scrolling:touch]">
          <p>{blocked.message}</p>
          <div>
            <p className="font-semibold text-on-surface text-xs mb-2">O que fazer agora</p>
            <ul className="list-disc pl-4 space-y-1.5 text-xs">
              {WHATSAPP_SECURITY_ORIENTATION_BULLETS.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          {blocked.reason === 'duplicate_number' ? (
            <p className="text-xs">
              Você pode continuar usando o modo <strong className="text-on-surface">Notificações KLIEEN</strong>{' '}
              sem conectar seu número pessoal.
            </p>
          ) : null}
        </div>

        <div className="px-4 py-4 sm:px-5 border-t border-outline-variant/30 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold hover:bg-primary/90 cursor-pointer touch-manipulation"
          >
            Entendi
          </button>
        </div>
      </div>
    </div>
  )
}

function TestConnectionModal({
  open,
  phone,
  onPhoneChange,
  onClose,
  onSend,
  isPending,
}: {
  open: boolean
  phone: string
  onPhoneChange: (v: string) => void
  onClose: () => void
  onSend: () => void
  isPending: boolean
}) {
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center p-0 sm:p-4 bg-black/50 backdrop-blur-sm overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wa-test-title"
    >
      <div className="relative w-full sm:max-w-md max-h-[min(92dvh,560px)] rounded-t-3xl sm:rounded-3xl border border-outline-variant/50 border-b-0 sm:border-b bg-surface-container-lowest shadow-xl pb-[env(safe-area-inset-bottom,0px)]">
        <div className="flex items-center justify-between gap-3 px-4 py-4 sm:px-5 border-b border-outline-variant/30">
          <h2 id="wa-test-title" className="text-base font-bold text-on-surface pr-8">
            Testar conexão
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 p-1.5 rounded-xl text-on-surface-variant hover:bg-surface-container-high cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 py-4 sm:px-5 space-y-3">
          <label htmlFor="wa-test-phone" className="block text-xs font-semibold text-on-surface">
            Número de telefone para receber a mensagem de teste
          </label>
          <input
            id="wa-test-phone"
            type="tel"
            inputMode="numeric"
            value={phone}
            onChange={(e) => onPhoneChange(e.target.value)}
            autoComplete="off"
            placeholder="Ex: 5511999998888"
            className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-surface-container-high text-on-surface text-base sm:text-sm placeholder:text-outline/50 focus:outline-none focus:ring-2 focus:ring-primary border border-outline-variant/30 focus:border-primary transition touch-manipulation"
          />
          <p className="text-[11px] text-on-surface-variant">
            Use código do país + DDD + número.
          </p>
          <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-outline-variant text-on-surface text-sm font-semibold hover:bg-surface-container-high cursor-pointer touch-manipulation"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={onSend}
              disabled={isPending || !phone.trim()}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer touch-manipulation"
            >
              {isPending
                ? <span className="inline-flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Enviando...</span>
                : 'Enviar teste'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function WhatsAppQrModal({
  open,
  qrBase64,
  secondsLeft,
  onRefresh,
  onClose,
  isRefreshing,
  isVerifyingSecurity,
}: {
  open: boolean
  qrBase64: string | null
  secondsLeft: number
  onRefresh: () => void
  onClose: () => void
  isRefreshing: boolean
  isVerifyingSecurity?: boolean
}) {
  if (!open || !qrBase64) return null

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wa-qr-title"
      onClick={e => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className="relative w-full max-w-sm rounded-3xl border border-outline-variant/50 bg-surface-container-lowest shadow-2xl pb-[env(safe-area-inset-bottom,0px)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-4 py-4 border-b border-outline-variant/30">
          <h2 id="wa-qr-title" className="text-base font-bold text-on-surface pr-8">
            Conectar WhatsApp
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 p-1.5 rounded-xl text-on-surface-variant hover:bg-surface-container-high cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 py-5 sm:px-6 flex flex-col items-center gap-4">
          <p className="text-sm text-on-surface-variant text-center leading-relaxed">
            No celular: WhatsApp → <strong className="text-on-surface">Aparelhos conectados</strong> →{' '}
            <strong className="text-on-surface">Conectar um aparelho</strong> e escaneie o código abaixo.
          </p>

          {isVerifyingSecurity ? (
            <div className="flex flex-col items-center gap-2 py-6 text-center">
              <Loader2 className="w-8 h-8 animate-spin text-primary" aria-hidden />
              <p className="text-sm font-semibold text-on-surface">Verificando segurança do WhatsApp…</p>
              <p className="text-xs text-on-surface-variant max-w-xs">
                Validamos histórico e uso do número para reduzir risco de bloqueio.
              </p>
            </div>
          ) : (
          <>
          <div className="rounded-2xl bg-white p-4 shadow-inner ring-2 ring-primary/30">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`data:image/png;base64,${qrBase64}`}
              alt="QR Code para conectar o WhatsApp"
              className="block w-[min(280px,calc(100vw-4rem))] max-w-full h-auto"
            />
          </div>

          <p className="text-xs text-on-surface-variant font-mono tabular-nums">
            O QR renova automaticamente em {secondsLeft}s
          </p>

          <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="min-h-[44px] flex-1 sm:flex-none px-4 py-2.5 rounded-xl border border-outline-variant text-on-surface text-sm font-semibold hover:bg-surface-container-high disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer touch-manipulation inline-flex items-center justify-center gap-2"
            >
              {isRefreshing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
                  Atualizando…
                </>
              ) : (
                'Atualizar QR agora'
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold hover:bg-primary/90 cursor-pointer touch-manipulation"
            >
              Fechar
            </button>
          </div>

          <p className="text-[11px] text-on-surface-variant/80 text-center leading-relaxed">
            Mantenha esta janela aberta até o WhatsApp confirmar a conexão. Você pode fechar e reabrir o QR pelo
            botão na página.
          </p>
          </>
          )}
        </div>
      </div>
    </div>
  )
}

function DisconnectConfirmModal({
  open,
  onClose,
  onConfirm,
  isPending,
}: {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  isPending: boolean
}) {
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center p-0 sm:p-4 bg-black/50 backdrop-blur-sm overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wa-disconnect-title"
    >
      <div className="relative w-full sm:max-w-md max-h-[min(92dvh,420px)] rounded-t-3xl sm:rounded-3xl border border-outline-variant/50 border-b-0 sm:border-b bg-surface-container-lowest shadow-xl pb-[env(safe-area-inset-bottom,0px)]">
        <div className="flex items-center justify-between gap-3 px-4 py-4 sm:px-5 border-b border-outline-variant/30">
          <h2 id="wa-disconnect-title" className="text-base font-bold text-on-surface pr-8">
            Desconectar WhatsApp
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 p-1.5 rounded-xl text-on-surface-variant hover:bg-surface-container-high cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-4 py-4 sm:px-5 space-y-4">
          <p className="text-sm text-on-surface-variant leading-relaxed">
            Remover a conexão no servidor de integração e apagar os dados desta integração no KLIEEN?
            Você poderá conectar novamente depois pelo QR code.
          </p>
          <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-outline-variant text-on-surface text-sm font-semibold hover:bg-surface-container-high disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer touch-manipulation"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={isPending}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-error text-on-error text-sm font-semibold hover:bg-error/90 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer inline-flex items-center justify-center gap-2 touch-manipulation"
            >
              {isPending ? <><Loader2 className="w-4 h-4 animate-spin" /> Desconectando...</> : 'Desconectar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function DebugButton({
  label,
  isPending,
  disabled,
  disabledHint,
  state,
  onClick,
}: {
  label: string
  isPending: boolean
  disabled: boolean
  disabledHint?: string
  state: IntegrationFormState
  onClick: () => void
}) {
  return (
    <div className="space-y-3">
      {state && 'error' in state && (
        <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-error/10 border border-error/20 text-error text-sm">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{state.error}</span>
        </div>
      )}
      {state && 'success' in state && (
        <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 text-green-700 dark:text-green-300 text-sm">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{state.message}</span>
        </div>
      )}
      <button
        type="button"
        onClick={onClick}
        disabled={isPending || disabled}
        title={disabled ? disabledHint : undefined}
        className="flex w-full sm:w-auto items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl border border-outline-variant bg-surface-container-lowest hover:bg-surface-container-high text-on-surface text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer touch-manipulation"
      >
        {isPending
          ? <><Loader2 className="w-4 h-4 animate-spin" /> Enviando...</>
          : <><Send className="w-4 h-4" /> {label}</>
        }
      </button>
      {disabled && disabledHint && (
        <p className="text-[11px] text-outline">{disabledHint}</p>
      )}
    </div>
  )
}

// ── Main ───────────────────────────────────────────────────────────────────

function resolveDeliveryMode(waEnabled: boolean | undefined): 'klieen' | 'own' {
  return waEnabled ? 'own' : 'klieen'
}

export function EvolutionIntegrationCard({
  initial,
  initialClientConnected,
  managedAvailable,
  canUseOwnEvolution = true,
}: Props) {
  const router = useRouter()
  const evolutionService = useEvolutionServiceAvailability()
  const [deliveryMode, setDeliveryMode] = useState<'klieen' | 'own'>(() =>
    resolveDeliveryMode(initial?.wa_enabled),
  )
  const [termsOpen, setTermsOpen] = useState(false)
  const [consentInput, setConsentInput] = useState('')
  const [testModalOpen, setTestModalOpen] = useState(false)
  const [qrModalOpen, setQrModalOpen] = useState(false)
  const [disconnectModalOpen, setDisconnectModalOpen] = useState(false)
  const [testPhone, setTestPhone] = useState('')
  const [prefsState, setPrefsState] = useState<IntegrationFormState>(undefined)
  const [isSavingPrefs, startSavePrefs] = useTransition()

  const [isPendingWa, startTestWa] = useTransition()
  const [isPairing, startPairing] = useTransition()
  const [isRefreshingQr, startRefreshQr] = useTransition()
  const [isDisconnecting, startDisconnect] = useTransition()

  const [waTestState, setWaTestState] = useState<IntegrationFormState>(undefined)
  const [pairingError, setPairingError] = useState<string | null>(null)
  const [qrBase64, setQrBase64] = useState<string | null>(null)
  const [remoteConnected, setRemoteConnected] = useState(initialClientConnected)
  const [klieenServerConnected, setKlieenServerConnected] = useState(false)
  const [pairingSession, setPairingSession] = useState(false)
  const [qrSecondsLeft, setQrSecondsLeft] = useState(30)
  const [disconnectState, setDisconnectState] = useState<IntegrationFormState>(undefined)
  const [isCheckingKlieenStatus, setIsCheckingKlieenStatus] = useState(false)
  const [isCheckingOwnStatus, setIsCheckingOwnStatus] = useState(false)
  const [isVerifyingSecurity, setIsVerifyingSecurity] = useState(false)
  const [securityBlocked, setSecurityBlocked] = useState<WhatsAppSecurityBlockedPayload | null>(null)
  const [securityBlockedOpen, setSecurityBlockedOpen] = useState(false)

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const qrTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const lastAlertedErrorRef = useRef<string | null>(null)
  const connectedRefreshDoneRef = useRef(false)
  const pairingSessionRef = useRef(false)

  const isConfigured = Boolean(
    initial?.api_key_masked && initial?.server_url && initial?.instance_name,
  )

  const showOwnFlow = deliveryMode === 'own'

  useEffect(() => {
    pairingSessionRef.current = pairingSession
  }, [pairingSession])

  const clearPairingTimers = useCallback(() => {
    if (pollRef.current) clearInterval(pollRef.current)
    if (qrTimerRef.current) clearInterval(qrTimerRef.current)
    pollRef.current = null
    qrTimerRef.current = null
  }, [])

  const applySecurityBlocked = useCallback(
    (blocked: WhatsAppSecurityBlockedPayload) => {
      setSecurityBlocked(blocked)
      setSecurityBlockedOpen(true)
      setRemoteConnected(false)
      setPairingSession(false)
      setQrBase64(null)
      setQrModalOpen(false)
      setPairingError(null)
      setIsVerifyingSecurity(false)
      clearPairingTimers()
      connectedRefreshDoneRef.current = false
      router.refresh()
    },
    [clearPairingTimers, router],
  )

  const runStatusPoll = useCallback(
    async (opts?: { updateDisconnected?: boolean; duringPairing?: boolean }) => {
      if (opts?.duringPairing) setIsVerifyingSecurity(true)
      try {
        const s = await getEvolutionConnectionStatus()
        if ('error' in s && s.error) {
          if (opts?.updateDisconnected) {
            void evolutionService?.recheck()
          }
          return
        }
        if ('success' in s && s.success && s.securityBlocked) {
          applySecurityBlocked(s.securityBlocked)
          return
        }
        if ('success' in s && s.success && s.connected) {
          setRemoteConnected(true)
          setPairingSession(false)
          setQrBase64(null)
          setQrModalOpen(false)
          setPairingError(null)
          clearPairingTimers()
          if (!connectedRefreshDoneRef.current) {
            connectedRefreshDoneRef.current = true
            router.refresh()
          }
          return
        }
        if ('success' in s && s.success && !s.connected && opts?.updateDisconnected) {
          setRemoteConnected(false)
          connectedRefreshDoneRef.current = false
          router.refresh()
        }
      } finally {
        if (opts?.duringPairing) setIsVerifyingSecurity(false)
      }
    },
    [applySecurityBlocked, clearPairingTimers, evolutionService, router],
  )

  useEffect(() => {
    setRemoteConnected(initialClientConnected)
    setDeliveryMode(resolveDeliveryMode(initial?.wa_enabled))
    if (!initialClientConnected) {
      connectedRefreshDoneRef.current = false
    }
  }, [initial?.wa_enabled, initial?.updated_at, initialClientConnected])

  const runRefreshQr = useCallback(() => {
    if (!pairingSessionRef.current) return
    startRefreshQr(async () => {
      const r = await refreshEvolutionQr()
      if ('error' in r) {
        // Requisição pode ter sido disparada antes do pareamento concluir.
        if (!pairingSessionRef.current) return
        setPairingError(r.error)
        return
      }
      if ('success' in r && r.connected) {
        void runStatusPoll({ duringPairing: true })
        return
      }
      if ('success' in r && r.qrcodeBase64) {
        setQrBase64(r.qrcodeBase64)
        setQrSecondsLeft(30)
      }
    })
  }, [runStatusPoll, startRefreshQr])

  const refreshKlieenServerStatus = useCallback(async () => {
    setIsCheckingKlieenStatus(true)
    const status = await getKlieenNativeServerStatus()
    if ('success' in status) {
      setKlieenServerConnected(status.connected)
    } else {
      setKlieenServerConnected(false)
    }
    setIsCheckingKlieenStatus(false)
  }, [])

  const checkOwnConnectionStatus = useCallback(async () => {
    if (!managedAvailable) return
    setIsCheckingOwnStatus(true)
    await runStatusPoll({ updateDisconnected: true })
    setIsCheckingOwnStatus(false)
  }, [managedAvailable, runStatusPoll])

  useEffect(() => {
    if (!managedAvailable || !isConfigured || !showOwnFlow) return
    const t = setTimeout(() => {
      void checkOwnConnectionStatus()
    }, 0)
    return () => clearTimeout(t)
  }, [managedAvailable, isConfigured, showOwnFlow, checkOwnConnectionStatus])

  useEffect(() => {
    if (!managedAvailable || deliveryMode !== 'klieen') return
    void refreshKlieenServerStatus()
    const id = window.setInterval(() => {
      void refreshKlieenServerStatus()
    }, 15000)
    return () => window.clearInterval(id)
  }, [managedAvailable, deliveryMode, refreshKlieenServerStatus])

  useEffect(() => {
    if (!pairingSession || !managedAvailable) return

    pollRef.current = setInterval(() => {
      void runStatusPoll({ duringPairing: true })
    }, 5000)

    return () => {
      if (pollRef.current) clearInterval(pollRef.current)
      pollRef.current = null
    }
  }, [pairingSession, managedAvailable, runStatusPoll])

  useEffect(() => {
    if (!pairingSession || !qrBase64) {
      if (qrTimerRef.current) clearInterval(qrTimerRef.current)
      qrTimerRef.current = null
      return
    }

    if (qrTimerRef.current) clearInterval(qrTimerRef.current)
    qrTimerRef.current = setInterval(() => {
      setQrSecondsLeft((prev) => {
        if (prev <= 1) {
          queueMicrotask(() => runRefreshQr())
          return 30
        }
        return prev - 1
      })
    }, 1000)

    return () => {
      if (qrTimerRef.current) clearInterval(qrTimerRef.current)
      qrTimerRef.current = null
    }
  }, [pairingSession, qrBase64, runRefreshQr])

  useEffect(
    () => () => {
      clearPairingTimers()
    },
    [clearPairingTimers],
  )

  useEffect(() => {
    if (!prefsState || !('error' in prefsState)) return
    if (lastAlertedErrorRef.current === prefsState.error) return
    lastAlertedErrorRef.current = prefsState.error
    window.alert(prefsState.error)
  }, [prefsState])

  function handleStartPairing() {
    setPairingError(null)
    startPairing(async () => {
      const r = await startEvolutionPairing()
      if ('error' in r) {
        setPairingError(r.error)
        setPairingSession(false)
        setQrBase64(null)
        void evolutionService?.recheck()
        return
      }
      if (r.success && r.securityBlocked) {
        applySecurityBlocked(r.securityBlocked)
        return
      }
      if (r.success && r.connected) {
        setRemoteConnected(true)
        setDeliveryMode('own')
        setPairingSession(false)
        setQrBase64(null)
        setQrModalOpen(false)
        connectedRefreshDoneRef.current = false
        router.refresh()
        return
      }
      if (r.success && r.qrcodeBase64) {
        setQrBase64(r.qrcodeBase64)
        setQrSecondsLeft(30)
        setPairingSession(true)
        setQrModalOpen(true)
        setRemoteConnected(false)
        router.refresh()
      }
    })
  }

  function onClickConnectWhatsApp() {
    if (!showOwnFlow || !managedAvailable) return
    setConsentInput('')
    setTermsOpen(true)
  }

  function onTermsContinue() {
    setTermsOpen(false)
    setConsentInput('')
    handleStartPairing()
  }

  function handleTestWa() {
    startTestWa(async () => {
      setWaTestState(await sendWhatsAppTestMessage(testPhone))
      setTestModalOpen(false)
    })
  }

  function persistDeliveryMode(nextMode: 'klieen' | 'own') {
    // Permite trocar para "Meu WhatsApp" para iniciar o pareamento por QR,
    // mesmo sem integração salva ainda.
    if (nextMode === 'own' && !isConfigured) {
      return
    }
    startSavePrefs(async () => {
      const fd = new FormData()
      fd.set('wa_enabled', String(nextMode === 'own'))
      const result = await saveEvolutionWhatsAppPreferences(undefined, fd)
      setPrefsState(result)
      if (result && 'success' in result && result.success) {
        router.refresh()
      }
    })
  }

  function handleChangeMode(nextMode: 'klieen' | 'own') {
    if (nextMode === 'own' && !canUseOwnEvolution) return
    setDeliveryMode(nextMode)
    setPrefsState(undefined)
    persistDeliveryMode(nextMode)
    if (nextMode === 'own' && managedAvailable) {
      void checkOwnConnectionStatus()
    }
  }

  function handleDisconnect() {
    setDisconnectModalOpen(false)
    setDisconnectState(undefined)
    startDisconnect(async () => {
      const r = await disconnectManagedEvolution()
      setDisconnectState(r)
      if (r && 'success' in r && r.success) {
        clearPairingTimers()
        setRemoteConnected(false)
        setPairingSession(false)
        setQrBase64(null)
        setQrModalOpen(false)
        setPairingError(null)
        setDeliveryMode('klieen')
        router.refresh()
      }
    })
  }

  const channelActive =
    deliveryMode === 'own' && isConfigured && remoteConnected

  const consentOk =
    normalizeConsentInput(consentInput) === normalizeConsentInput(CONSENT_PHRASE)
  const klieenActive = klieenServerConnected

  return (
    <div className="rounded-2xl sm:rounded-3xl border border-outline-variant/50 bg-surface-container-lowest overflow-hidden shadow-[0_8px_20px_rgba(0,80,97,0.07)]">

      <div className="px-4 py-4 sm:px-6 sm:py-4 border-b border-outline-variant/30 bg-surface-container-low/50 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <span className="flex items-center justify-center w-9 h-9 rounded-xl bg-[#25D366]/10 shrink-0 mt-0.5">
            <MessageCircle className="w-5 h-5 text-[#25D366]" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-on-surface">Notificações por WhatsApp</h2>
            <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
              Escolha entre usar o número da KLIEEN ou o WhatsApp do seu consultório para enviar as
              notificações.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 lg:max-w-[min(100%,22rem)] lg:justify-end">
          <span
            className={[
              'inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1.5 rounded-full border max-w-full',
              klieenActive
                ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                : 'bg-surface-container text-outline border-outline-variant/40',
            ].join(' ')}
          >
            {klieenActive ? <Wifi className="w-3 h-3 shrink-0" /> : <WifiOff className="w-3 h-3 shrink-0" />}
            <span className="truncate sm:hidden">{klieenActive ? 'KLIEEN: ON' : 'KLIEEN: OFF'}</span>
            <span className="truncate hidden sm:inline">
              {klieenActive ? 'KLIEEN nativo: ON' : 'KLIEEN nativo: OFF'}
            </span>
          </span>
          <span
            className={[
              'inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1.5 rounded-full border max-w-full',
              channelActive
                ? 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300 border-green-200 dark:border-green-800'
                : 'bg-surface-container text-outline border-outline-variant/40',
            ].join(' ')}
          >
            {channelActive ? <Wifi className="w-3 h-3 shrink-0" /> : <WifiOff className="w-3 h-3 shrink-0" />}
            <span className="truncate sm:hidden">{channelActive ? 'Seu número: ON' : 'Seu número: OFF'}</span>
            <span className="truncate hidden sm:inline">
              {channelActive ? 'Ativo no WhatsApp do cliente' : 'WhatsApp do cliente inativo'}
            </span>
          </span>
        </div>
      </div>

      {!managedAvailable && (
        <div className="px-4 py-4 sm:px-6 border-b border-outline-variant/20 bg-amber-50/50 dark:bg-amber-900/15">
          <p className="text-xs text-on-surface-variant">
            A integração gerenciada não está configurada neste ambiente (variáveis do servidor).
            Entre em contato com o suporte KLIEEN.
          </p>
        </div>
      )}

      <div className="px-4 py-5 sm:px-6 sm:py-6 space-y-6">
        <div className="space-y-3">
          <p className="text-xs font-semibold text-on-surface">Como enviar as mensagens</p>
          <div className="grid gap-3">
            <ModeRadio
              id="mode-klieen"
              name="delivery_mode"
              checked={deliveryMode === 'klieen'}
              onChange={() => handleChangeMode('klieen')}
              title="Notificações KLIEEN"
              description="Lembretes e avisos pelo fluxo configurado na plataforma (integração em segundo plano). Recomendado se você não quiser usar seu próprio número."
            />
            <ModeRadio
              id="mode-own"
              name="delivery_mode"
              checked={deliveryMode === 'own'}
              onChange={() => handleChangeMode('own')}
              title="Meu WhatsApp"
              description={
                canUseOwnEvolution
                  ? 'As mensagens saem do número que você conectar aqui. Ative esta opção para liberar Conectar WhatsApp e o pareamento por QR code.'
                  : 'Conecte seu próprio número no plano Pro para enviar mensagens com o WhatsApp do consultório.'
              }
              disabled={!canUseOwnEvolution}
              badge={!canUseOwnEvolution ? <PlanProSectionBadge /> : undefined}
            />
          </div>
        </div>

        {pairingError && showOwnFlow && (
          <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-error/10 border border-error/20 text-error text-sm">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{pairingError}</span>
          </div>
        )}

        {initial?.wa_security_status === 'rejected' && showOwnFlow && !remoteConnected && (
          <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-100 text-sm">
            <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" />
            <span>
              A última tentativa de conexão foi recusada na verificação de segurança.
              {initial.wa_security_rejected_reason === 'duplicate_number'
                ? ' Este número já está em uso em outro consultório na KLIEEN.'
                : initial.wa_security_rejected_reason === 'low_history'
                  ? ' O WhatsApp parece ter histórico insuficiente.'
                  : ' Tente novamente em alguns minutos.'}{' '}
              <button
                type="button"
                onClick={() => {
                  const reason = initial.wa_security_rejected_reason ?? 'check_unavailable'
                  setSecurityBlocked(whatsAppSecurityBlockedCopy(reason))
                  setSecurityBlockedOpen(true)
                }}
                className="font-semibold underline cursor-pointer"
              >
                Ver orientações
              </button>
            </span>
          </div>
        )}

        {remoteConnected && showOwnFlow && (
          <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 text-green-800 dark:text-green-200 text-sm">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            <span>
              {initial?.connected_whatsapp_display ? (
                <>
                  WhatsApp conectado ao telefone{' '}
                  <strong className="font-semibold">{initial.connected_whatsapp_display}</strong>.
                </>
              ) : (
                'WhatsApp conectado e ativo no número do cliente.'
              )}
            </span>
          </div>
        )}

        {showOwnFlow && managedAvailable && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-wrap">
            {isCheckingOwnStatus && (
              <p className="text-xs text-on-surface-variant inline-flex items-center gap-2 w-full sm:w-auto">
                <Loader2 className="w-4 h-4 animate-spin" />
                Verificando conexão do WhatsApp...
              </p>
            )}
            {!remoteConnected && !isCheckingOwnStatus && (
              <button
                type="button"
                disabled={!managedAvailable || isPairing}
                onClick={onClickConnectWhatsApp}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] w-full sm:w-auto px-5 py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer touch-manipulation"
              >
                {isPairing
                  ? <><Loader2 className="w-4 h-4 animate-spin" /> Conectando...</>
                  : <><QrCode className="w-4 h-4" /> Conectar WhatsApp</>
                }
              </button>
            )}
            {remoteConnected && isConfigured && (
              <button
                type="button"
                disabled={isDisconnecting || isPairing}
                onClick={() => setDisconnectModalOpen(true)}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] w-full sm:w-auto px-5 py-2.5 rounded-xl border border-error/40 bg-error/5 text-error text-sm font-semibold hover:bg-error/10 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer touch-manipulation"
              >
                {isDisconnecting
                  ? <><Loader2 className="w-4 h-4 animate-spin" /> Removendo...</>
                  : <><Unplug className="w-4 h-4" /> Desconectar integração</>
                }
              </button>
            )}
            {pairingSession && qrBase64 && (
              <p className="text-xs text-on-surface-variant font-mono w-full sm:w-auto text-center sm:text-left">
                Próxima atualização do QR em {qrSecondsLeft}s
              </p>
            )}
          </div>
        )}

        {disconnectState && 'error' in disconnectState && (
          <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-error/10 border border-error/20 text-error text-sm">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{disconnectState.error}</span>
          </div>
        )}
        {disconnectState && 'success' in disconnectState && (
          <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 text-green-700 dark:text-green-300 text-sm">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{disconnectState.message}</span>
          </div>
        )}

        {showOwnFlow && pairingSession && (qrBase64 || isVerifyingSecurity) && !remoteConnected && (
          <div className="flex flex-col items-center gap-3 p-4 rounded-2xl border border-primary/30 bg-primary/5">
            <p className="text-xs text-on-surface-variant text-center leading-relaxed">
              {isVerifyingSecurity
                ? 'Verificando segurança do WhatsApp após a leitura do QR…'
                : 'Aguardando leitura do QR no celular. O código abre em uma janela dedicada para facilitar o escaneamento.'}
            </p>
            {!isVerifyingSecurity && qrBase64 ? (
            <button
              type="button"
              onClick={() => setQrModalOpen(true)}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] w-full sm:w-auto px-5 py-2.5 rounded-xl border border-primary/40 bg-surface-container-lowest text-on-surface text-sm font-semibold hover:bg-surface-container-high transition cursor-pointer touch-manipulation"
            >
              <QrCode className="w-4 h-4 text-primary" aria-hidden />
              Abrir QR code
            </button>
            ) : isVerifyingSecurity ? (
              <Loader2 className="w-6 h-6 animate-spin text-primary" aria-hidden />
            ) : null}
          </div>
        )}

        <div className="border-t border-outline-variant/20" />

        <div className="space-y-4">
          {deliveryMode === 'klieen' && !klieenActive && (
            <p className="text-xs text-on-surface-variant">
              Serviço indisponível no momento.
            </p>
          )}
          {deliveryMode === 'klieen' && !isConfigured && (
            <p className="text-xs text-on-surface-variant leading-relaxed">
              As notificações pela KLIEEN já estão disponíveis. Se quiser enviar pelo seu próprio número,
              escolha <strong className="text-on-surface">Meu WhatsApp</strong> e conclua a conexão.
            </p>
          )}

          {isSavingPrefs && (
            <p className="text-xs text-on-surface-variant inline-flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              Salvando modo de envio...
            </p>
          )}
          {deliveryMode === 'klieen' && isCheckingKlieenStatus && (
            <p className="text-xs text-on-surface-variant inline-flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              Atualizando status do servidor KLIEEN...
            </p>
          )}
        </div>
      </div>

      {showOwnFlow && (
        <div className="px-4 py-5 sm:px-6 border-t border-outline-variant/30 bg-surface-container-low/40 space-y-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:pb-5">
          <div>
            <h3 className="text-sm font-bold text-on-surface">Testar conexão</h3>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Envie uma mensagem de teste para qualquer número informado no pop-up.
            </p>
          </div>

          <DebugButton
            label="Testar conexão"
            isPending={isPendingWa}
            disabled={!isConfigured}
            disabledHint="Conecte o WhatsApp pelo QR Code antes de testar"
            state={waTestState}
            onClick={() => setTestModalOpen(true)}
          />
        </div>
      )}

      <WhatsAppTermsModal
        open={termsOpen}
        consentInput={consentInput}
        onConsentInputChange={setConsentInput}
        onClose={() => {
          setTermsOpen(false)
          setConsentInput('')
        }}
        onContinue={onTermsContinue}
        canContinue={consentOk}
      />
      <TestConnectionModal
        open={testModalOpen}
        phone={testPhone}
        onPhoneChange={setTestPhone}
        onClose={() => {
          if (isPendingWa) return
          setTestModalOpen(false)
        }}
        onSend={handleTestWa}
        isPending={isPendingWa}
      />
      <DisconnectConfirmModal
        open={disconnectModalOpen}
        onClose={() => {
          if (isDisconnecting) return
          setDisconnectModalOpen(false)
        }}
        onConfirm={handleDisconnect}
        isPending={isDisconnecting}
      />
      <WhatsAppQrModal
        open={qrModalOpen}
        qrBase64={qrBase64}
        secondsLeft={qrSecondsLeft}
        onRefresh={runRefreshQr}
        onClose={() => setQrModalOpen(false)}
        isRefreshing={isRefreshingQr}
        isVerifyingSecurity={isVerifyingSecurity}
      />
      <WhatsAppSecurityBlockedModal
        open={securityBlockedOpen}
        blocked={securityBlocked}
        onClose={() => {
          setSecurityBlockedOpen(false)
          setSecurityBlocked(null)
        }}
      />
    </div>
  )
}
