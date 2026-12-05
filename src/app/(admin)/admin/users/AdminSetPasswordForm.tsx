'use client'

import { useActionState, useEffect, useState } from 'react'
import { KeyRound, Loader2 } from 'lucide-react'
import {
  adminSetUserPassword,
  type AdminSetUserPasswordState,
} from '@/lib/actions/admin-user-security'

type Props = {
  userId: string
  userLabel: string
}

export function AdminSetPasswordForm({ userId, userLabel }: Props) {
  const [open, setOpen] = useState(false)
  const [state, formAction, isPending] = useActionState<AdminSetUserPasswordState, FormData>(
    adminSetUserPassword,
    undefined,
  )

  useEffect(() => {
    if (state && 'success' in state) {
      setOpen(false)
    }
  }, [state])

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-outline-variant/40 bg-surface-container px-2.5 py-1.5 text-[11px] font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-highest/50"
      >
        <KeyRound className="h-3.5 w-3.5 shrink-0" />
        Redefinir senha
      </button>
    )
  }

  return (
    <form
      action={formAction}
      className="mt-3 w-full max-w-md rounded-xl border border-outline-variant/30 bg-surface-container p-3 space-y-3"
    >
      <input type="hidden" name="target_user_id" value={userId} />
      <p className="text-xs font-semibold text-on-surface">Nova senha — {userLabel}</p>
      <p className="text-[11px] text-outline leading-snug">
        Exige a senha administrativa extra. A conta do usuário será desconectada de todos os
        dispositivos.
      </p>

      {state && 'error' in state && (
        <p className="rounded-lg bg-error-container/30 px-2.5 py-2 text-xs text-error">{state.error}</p>
      )}
      {state && 'success' in state && (
        <p className="rounded-lg bg-primary/10 px-2.5 py-2 text-xs text-primary">
          Senha alterada com sucesso.
        </p>
      )}

      <div className="space-y-1">
        <label htmlFor={`senha_extra_${userId}`} className="text-[11px] font-semibold text-outline">
          Senha administrativa extra
        </label>
        <input
          id={`senha_extra_${userId}`}
          name="senha_extra_admin"
          type="password"
          required
          autoComplete="off"
          className="w-full rounded-lg border border-outline-variant/40 bg-surface-container-low px-3 py-2 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
        />
      </div>

      <div className="space-y-1">
        <label htmlFor={`new_password_${userId}`} className="text-[11px] font-semibold text-outline">
          Nova senha do usuário
        </label>
        <input
          id={`new_password_${userId}`}
          name="new_password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          className="w-full rounded-lg border border-outline-variant/40 bg-surface-container-low px-3 py-2 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
        />
      </div>

      <div className="space-y-1">
        <label htmlFor={`confirm_password_${userId}`} className="text-[11px] font-semibold text-outline">
          Confirmar nova senha
        </label>
        <input
          id={`confirm_password_${userId}`}
          name="confirm_password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          className="w-full rounded-lg border border-outline-variant/40 bg-surface-container-low px-3 py-2 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
        />
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-on-primary disabled:opacity-60"
        >
          {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
          Confirmar alteração
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="cursor-pointer rounded-lg border border-outline-variant/40 px-3 py-2 text-xs font-semibold text-on-surface-variant hover:bg-surface-container-highest/50"
        >
          Cancelar
        </button>
      </div>
    </form>
  )
}
