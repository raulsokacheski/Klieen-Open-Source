'use client'

import { useState, useTransition } from 'react'
import { ShieldCheck, ShieldOff, Loader2, AlertCircle, Trash2, AlertTriangle } from 'lucide-react'
import { useRouter } from 'next/navigation'
import type { DataConsent } from '@/lib/actions/privacy'
import { eraseMyDataFromBusiness } from '@/lib/actions/privacy'

interface Props {
  consents: DataConsent[]
}

export function PrivacyClient({ consents: initial }: Props) {
  const router = useRouter()
  const [consents, setConsents] = useState(initial)
  const [confirmingId, setConfirmingId] = useState<string | null>(null)
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [, startTransition] = useTransition()

  const confirmingConsent = consents.find(c => c.business_id === confirmingId) ?? null

  function requestErase(businessId: string) {
    setError(null)
    setConfirmingId(businessId)
  }

  function cancelErase() {
    setConfirmingId(null)
  }

  function confirmErase(businessId: string) {
    if (pendingId) return
    setConfirmingId(null)
    setPendingId(businessId)
    setError(null)
    startTransition(async () => {
      const res = await eraseMyDataFromBusiness(businessId)
      if (res.error) {
        setError(res.error)
      } else {
        setConsents(prev => prev.filter(c => c.business_id !== businessId))
        router.refresh()
      }
      setPendingId(null)
    })
  }

  if (consents.length === 0) {
    return (
      <div className="rounded-2xl border border-outline-variant/40 px-6 py-12 text-center">
        <ShieldCheck className="w-10 h-10 mx-auto mb-3 text-on-surface-variant/30" />
        <p className="text-sm font-semibold text-on-surface-variant">Nenhum estabelecimento com acesso</p>
        <p className="text-xs text-outline mt-1 max-w-xs mx-auto">
          Quando você realizar um agendamento, o estabelecimento receberá acesso aos seus dados de contato.
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-on-surface-variant leading-relaxed">
        Os estabelecimentos abaixo têm acesso aos seus dados de contato por meio de agendamentos realizados.
        Pelo <span className="font-medium text-on-surface">Art. 18 da LGPD</span>, você pode solicitar a
        exclusão definitiva de todos os seus dados de um estabelecimento a qualquer momento.
        Essa ação remove todos os agendamentos, consentimentos e vínculos registrados naquele estabelecimento.
      </p>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-error/30 bg-error-container/20 px-4 py-3 text-sm text-error">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          {error}
        </div>
      )}

      {/* Confirmation dialog */}
      {confirmingConsent && (
        <div className="rounded-2xl border border-error/40 bg-error-container/10 px-5 py-4 flex flex-col gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-error shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-error">Exclusão irreversível de dados</p>
              <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                Todos os seus dados vinculados a{' '}
                <span className="font-semibold text-on-surface">{confirmingConsent.business_name}</span>{' '}
                serão permanentemente excluídos: histórico de agendamentos, consentimento e vínculos de conta.
                Esta ação não pode ser desfeita.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 justify-end">
            <button
              type="button"
              onClick={cancelErase}
              className="text-xs font-semibold px-4 py-2 rounded-xl border border-outline-variant/50 text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => confirmErase(confirmingConsent.business_id)}
              className="text-xs font-semibold px-4 py-2 rounded-xl bg-error text-on-error hover:brightness-110 transition-all cursor-pointer"
            >
              Sim, excluir tudo
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3">
        {consents.map(consent => {
          const isRevoked = !!consent.revoked_at
          const isPending = pendingId === consent.business_id
          const initials = consent.business_name.slice(0, 2).toUpperCase()

          return (
            <div
              key={consent.business_id}
              className={`flex items-center gap-4 rounded-2xl border px-5 py-4 transition-colors ${
                isRevoked
                  ? 'border-outline-variant/30 bg-surface-container-low/50 opacity-70'
                  : 'border-outline-variant/50 bg-surface-container-low'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary font-bold text-sm flex items-center justify-center shrink-0 select-none">
                {initials}
              </div>

              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-on-surface truncate">{consent.business_name}</p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  {isRevoked ? (
                    <>
                      <ShieldOff className="w-3 h-3 text-error shrink-0" />
                      <span className="text-xs text-error">Acesso revogado</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-3 h-3 text-green-500 shrink-0" />
                      <span className="text-xs text-on-surface-variant">
                        Acesso concedido desde{' '}
                        {new Date(consent.granted_at).toLocaleDateString('pt-BR')}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={!!pendingId || confirmingId === consent.business_id}
                onClick={() => requestErase(consent.business_id)}
                className="shrink-0 flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border border-error/40 text-error hover:bg-error-container/20 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    Excluir meus dados
                  </>
                )}
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
