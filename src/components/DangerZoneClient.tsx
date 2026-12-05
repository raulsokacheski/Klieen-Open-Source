'use client'

import { useState, useTransition } from 'react'
import { Trash2, AlertTriangle, Loader2, X, Building2, UserX } from 'lucide-react'
import { deleteCurrentBusiness, deleteAccount } from '@/lib/actions/business'

// ── Confirm dialog ────────────────────────────────────────────────────────────

interface ConfirmDialogProps {
  title: string
  description: string
  confirmPhrase: string
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
  isPending: boolean
  error: string | null
}

function ConfirmDialog({
  title, description, confirmPhrase, confirmLabel,
  onConfirm, onCancel, isPending, error,
}: ConfirmDialogProps) {
  const [typed, setTyped] = useState('')
  const match = typed.trim() === confirmPhrase

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
      onClick={e => { if (e.target === e.currentTarget) onCancel() }}
    >
      <div className="bg-surface-container-lowest rounded-3xl shadow-2xl w-full max-w-md overflow-hidden border border-outline-variant/50">
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-error/15">
          <div className="flex items-center gap-3">
            <span className="flex items-center justify-center w-9 h-9 rounded-xl bg-error/15 text-error shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </span>
            <h2 className="font-bold text-on-surface text-base">{title}</h2>
          </div>
          <button
            onClick={onCancel}
            className="w-8 h-8 flex items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          <p className="text-sm text-on-surface-variant leading-relaxed">{description}</p>

          <div className="bg-error/5 border border-error/20 rounded-xl px-4 py-3">
            <p className="text-xs font-semibold text-error mb-2">
              Para confirmar, escreva exatamente: <span className="font-mono bg-error/10 px-1 rounded">{confirmPhrase}</span>
            </p>
            <input
              type="text"
              value={typed}
              onChange={e => setTyped(e.target.value)}
              placeholder={confirmPhrase}
              autoFocus
              className="w-full px-3 py-2 rounded-lg border border-error/30 bg-surface-container-high text-on-surface placeholder-outline text-sm focus:outline-none focus:ring-2 focus:ring-error/50"
            />
          </div>

          {error && (
            <p className="text-sm text-error bg-error/5 border border-error/20 rounded-xl px-3 py-2">
              {error}
            </p>
          )}
        </div>

        <div className="px-6 pb-6 flex gap-3">
          <button
            onClick={onCancel}
            disabled={isPending}
            className="flex-1 py-2.5 rounded-xl border border-outline-variant text-on-surface font-semibold text-sm hover:bg-surface-container transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            onClick={onConfirm}
            disabled={!match || isPending}
            className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {isPending
              ? <><Loader2 className="w-4 h-4 animate-spin" /> Excluindo…</>
              : <><Trash2 className="w-4 h-4" /> {confirmLabel}</>
            }
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Main component ────────────────────────────────────────────────────────────

interface Props {
  businessName?: string
  userEmail?: string
  mode?: 'business' | 'account'
}

export function DangerZoneClient({ businessName, userEmail, mode }: Props) {
  const [dialog, setDialog] = useState<'business' | 'account' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function openDialog(type: 'business' | 'account') {
    setError(null)
    setDialog(type)
  }

  function handleBusinessDelete() {
    setError(null)
    startTransition(async () => {
      const res = await deleteCurrentBusiness()
      if (res?.error) setError(res.error)
    })
  }

  function handleAccountDelete() {
    setError(null)
    startTransition(async () => {
      const res = await deleteAccount()
      if (res?.error) setError(res.error)
    })
  }

  return (
    <>
      <div className="divide-y divide-error/10">
        {/* Delete business */}
        {mode !== 'account' && <div className="px-6 py-5 flex items-start justify-between gap-6">
          <div className="flex items-start gap-3">
            <Building2 className="w-4 h-4 text-error mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-on-surface">Excluir empresa</p>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Remove permanentemente <span className="font-semibold text-on-surface">{businessName}</span> e todos
                os seus dados: agendamentos, clientes, serviços e profissionais.
                Esta ação é <strong className="text-error">irreversível</strong>.
              </p>
            </div>
          </div>
          <button
            onClick={() => openDialog('business')}
            className="shrink-0 flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl border border-error/30 text-error bg-error/5 hover:bg-error/10 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Excluir empresa
          </button>
        </div>}

        {/* Delete account */}
        {mode !== 'business' && <div className="px-6 py-5 flex items-start justify-between gap-6">
          <div className="flex items-start gap-3">
            <UserX className="w-4 h-4 text-error mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-on-surface">Excluir conta</p>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Remove permanentemente a conta <span className="font-semibold text-on-surface">{userEmail}</span> e{' '}
                <strong className="text-error">todas</strong> as empresas e dados vinculados a ela.
                Você será desconectado imediatamente.
              </p>
            </div>
          </div>
          <button
            onClick={() => openDialog('account')}
            className="shrink-0 flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl border border-error/30 text-error bg-error/5 hover:bg-error/10 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Excluir conta
          </button>
        </div>}
      </div>

      {/* Dialogs */}
      {dialog === 'business' && (
        <ConfirmDialog
          title="Excluir empresa"
          description={`Você está prestes a excluir permanentemente "${businessName}" e todos os seus dados (agendamentos, clientes, serviços, profissionais, horários). Esta ação não pode ser desfeita.`}
          confirmPhrase={businessName ?? ''}
          confirmLabel="Sim, excluir empresa"
          onConfirm={handleBusinessDelete}
          onCancel={() => setDialog(null)}
          isPending={isPending}
          error={error}
        />
      )}
      {dialog === 'account' && (
        <ConfirmDialog
          title="Excluir conta permanentemente"
          description={`Você está prestes a excluir permanentemente a conta "${userEmail}" e TODOS os dados de todas as empresas vinculadas. Esta ação não pode ser desfeita. Você será desconectado imediatamente.`}
          confirmPhrase={userEmail ?? ''}
          confirmLabel="Sim, excluir minha conta"
          onConfirm={handleAccountDelete}
          onCancel={() => setDialog(null)}
          isPending={isPending}
          error={error}
        />
      )}
    </>
  )
}
