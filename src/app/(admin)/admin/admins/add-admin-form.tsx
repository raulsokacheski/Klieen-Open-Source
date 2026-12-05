'use client'

import { useState, useTransition } from 'react'
import { adminCreateAdmin } from '@/lib/actions/admin'
import { UserPlus } from 'lucide-react'

type Role = 'full_access' | 'support_access'

export function AddAdminForm() {
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('support_access')
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [isPending, startTransition] = useTransition()

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setSuccess(false)
    startTransition(async () => {
      const result = await adminCreateAdmin(email.trim(), role)
      if ('error' in result) {
        setError(result.error)
      } else {
        setSuccess(true)
        setEmail('')
      }
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="usuario@exemplo.com"
          className="flex-1 h-10 px-4 rounded-xl bg-surface-container border border-outline-variant/40 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40"
        />
        <select
          value={role}
          onChange={(e) => setRole(e.target.value as Role)}
          className="h-10 px-3 rounded-xl bg-surface-container border border-outline-variant/40 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
        >
          <option value="support_access">Acesso de suporte</option>
          <option value="full_access">Acesso total</option>
        </select>
        <button
          type="submit"
          disabled={isPending || !email.trim()}
          className="flex items-center gap-2 px-4 h-10 rounded-xl bg-primary text-on-primary text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
        >
          <UserPlus className="w-4 h-4" />
          {isPending ? 'Adicionando…' : 'Adicionar admin'}
        </button>
      </div>
      {error && (
        <p className="text-xs text-error bg-error/10 px-3 py-2 rounded-lg">{error}</p>
      )}
      {success && (
        <p className="text-xs text-primary bg-primary/10 px-3 py-2 rounded-lg">
          Administrador adicionado com sucesso.
        </p>
      )}
    </form>
  )
}
