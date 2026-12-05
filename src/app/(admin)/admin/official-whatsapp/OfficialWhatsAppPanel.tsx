'use client'

import { useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { CheckCircle2, Loader2, Wifi, WifiOff } from 'lucide-react'
import {
  adminDisconnectOfficialWhatsApp,
  getAdminOfficialWhatsAppStatus,
  adminRefreshOfficialWhatsAppQr,
  adminSendOfficialWhatsAppTest,
  adminStartOfficialWhatsAppPairing,
} from '@/lib/actions/admin'

type StatusShape = {
  configured: boolean
  connected: boolean
  instanceName: string | null
  hasApiKey: boolean
  connectedWhatsappDisplay: string | null
}

export function OfficialWhatsAppPanel({ initialStatus }: { initialStatus: StatusShape }) {
  const [status, setStatus] = useState(initialStatus)
  const [qrBase64, setQrBase64] = useState<string | null>(null)
  const [testPhone, setTestPhone] = useState('')
  const [feedback, setFeedback] = useState<string | null>(null)
  const [isCheckingStatus, setIsCheckingStatus] = useState(false)
  const [isPending, startTransition] = useTransition()

  async function refreshStatus() {
    setIsCheckingStatus(true)
    const latest = await getAdminOfficialWhatsAppStatus()
    setStatus(latest)
    setIsCheckingStatus(false)
    if (latest.connected) {
      setQrBase64(null)
      setFeedback(
        latest.connectedWhatsappDisplay
          ? `WhatsApp conectado ao telefone ${latest.connectedWhatsappDisplay}.`
          : 'WhatsApp oficial conectado e ativo.',
      )
    }
  }

  useEffect(() => {
    const id = window.setInterval(() => {
      void refreshStatus()
    }, 7000)
    return () => window.clearInterval(id)
  }, [])

  function runRefreshStatus() {
    startTransition(async () => {
      const pairing = await adminStartOfficialWhatsAppPairing()
      if ('error' in pairing) {
        setFeedback(pairing.error)
        return
      }
      if (pairing.qrcodeBase64) setQrBase64(pairing.qrcodeBase64)
      setStatus((s) => ({
        ...s,
        connected: Boolean(pairing.connected),
      }))
      if (pairing.connected) {
        setFeedback('Instância oficial já está conectada e ativa.')
      } else {
        setFeedback('QR atualizado para pareamento. Leia com o WhatsApp para ativar.')
      }
      await refreshStatus()
    })
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-outline-variant/30 p-4 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-on-surface">Status atual</p>
          <button
            type="button"
            onClick={() => void refreshStatus()}
            disabled={isCheckingStatus || isPending}
            className="rounded-lg border border-outline-variant/40 px-2.5 py-1 text-xs font-semibold text-on-surface disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isCheckingStatus ? 'Atualizando...' : 'Atualizar status'}
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold border ${status.connected ? 'bg-green-50 text-green-700 border-green-200' : 'bg-surface-container text-outline border-outline-variant/40'}`}>
            {status.connected ? <><Wifi className="w-3 h-3" /> Ativo</> : <><WifiOff className="w-3 h-3" /> Inativo</>}
          </span>
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold border ${status.configured ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-surface-container text-outline border-outline-variant/40'}`}>
            {status.configured ? 'Configuração OK' : 'Configuração pendente'}
          </span>
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold border ${status.hasApiKey ? 'bg-green-50 text-green-700 border-green-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
            {status.hasApiKey ? 'Chave da instância OK' : 'Aguardando chave da instância'}
          </span>
        </div>
        <p className="text-xs text-on-surface-variant">
          Instância oficial: <span className="font-semibold text-on-surface">{status.instanceName ?? '—'}</span>
        </p>
        {status.connected && status.connectedWhatsappDisplay ? (
          <p className="text-sm text-green-800 dark:text-green-200">
            WhatsApp conectado ao telefone{' '}
            <strong className="font-semibold">{status.connectedWhatsappDisplay}</strong>.
          </p>
        ) : null}
        {!status.configured && (
          <p className="mt-2 text-xs text-error">
            Configure o servidor Evolution na aba{' '}
            <Link href="/admin/integracao/whatsapp/servidor" className="font-semibold underline">
              Servidor
            </Link>{' '}
            antes de parear o WhatsApp oficial.
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={runRefreshStatus} disabled={isPending || !status.configured} className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary disabled:opacity-50 disabled:cursor-not-allowed">
          Conectar / obter QR
        </button>
        <button
          type="button"
          onClick={() => startTransition(async () => {
            const r = await adminRefreshOfficialWhatsAppQr()
            if ('error' in r) return setFeedback(r.error)
            setQrBase64(r.qrcodeBase64 ?? null)
            setFeedback('QR renovado.')
          })}
          disabled={isPending || !status.configured}
          className="rounded-xl border border-outline-variant px-4 py-2 text-sm font-semibold text-on-surface disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Renovar QR
        </button>
        <button
          type="button"
          onClick={() => startTransition(async () => {
            const r = await adminDisconnectOfficialWhatsApp()
            if ('error' in r) return setFeedback(r.error)
            setQrBase64(null)
            setStatus((s) => ({ ...s, connected: false }))
            setFeedback(r.message ?? 'Instância desconectada.')
          })}
          disabled={isPending || !status.configured}
          className="rounded-xl border border-error/40 px-4 py-2 text-sm font-semibold text-error disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Desconectar
        </button>
      </div>

      <div className="rounded-2xl border border-outline-variant/30 p-4 space-y-2">
        <p className="text-sm font-semibold text-on-surface">Teste de envio oficial</p>
        <input
          type="tel"
          value={testPhone}
          onChange={(e) => setTestPhone(e.target.value)}
          placeholder="11999998888"
          className="w-full rounded-xl border border-outline-variant/30 bg-surface-container-low px-3 py-2 text-sm"
        />
        <p className="text-[11px] text-on-surface-variant">O prefixo 55 (Brasil) é aplicado automaticamente no teste.</p>
        <button
          type="button"
          onClick={() => startTransition(async () => {
            const r = await adminSendOfficialWhatsAppTest(testPhone)
            setFeedback('error' in r ? r.error : (r.message ?? 'Teste enviado.'))
          })}
          disabled={isPending || !status.configured}
          className="rounded-xl bg-secondary px-4 py-2 text-sm font-semibold text-on-secondary disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Enviar teste
        </button>
      </div>

      {qrBase64 && (
        <div className="rounded-2xl border border-outline-variant/30 p-4">
          <p className="mb-3 text-xs text-on-surface-variant">
            QR gerado. Após leitura, o status muda automaticamente para ativo.
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`data:image/png;base64,${qrBase64}`} alt="QR oficial WhatsApp" className="w-full max-w-xs rounded-xl border border-outline-variant/30" />
        </div>
      )}

      {feedback && (
        <p className={`text-sm inline-flex items-center gap-2 ${status.connected ? 'text-green-700' : 'text-on-surface-variant'}`}>
          {status.connected ? <CheckCircle2 className="w-4 h-4" /> : <Loader2 className={`w-4 h-4 ${isPending ? 'animate-spin' : ''}`} />}
          {feedback}
        </p>
      )}
    </div>
  )
}
