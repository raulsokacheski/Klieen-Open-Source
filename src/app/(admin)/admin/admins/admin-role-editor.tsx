'use client'

import { useTransition, useState } from 'react'
import { adminUpdateAdminRole, adminDeactivateAdmin } from '@/lib/actions/admin'
import { Trash2 } from 'lucide-react'

type Role = 'full_access' | 'support_access'

interface Props {
  adminId: string
  currentRole: Role
  isActive: boolean
}

export function AdminRoleEditor({ adminId, currentRole, isActive }: Props) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function handleRoleChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const newRole = e.target.value as Role
    if (newRole === currentRole) return
    setError(null)
    startTransition(async () => {
      const result = await adminUpdateAdminRole(adminId, newRole)
      if ('error' in result) setError(result.error)
    })
  }

  function handleDeactivate() {
    if (!confirm('Desativar este administrador?')) return
    setError(null)
    startTransition(async () => {
      const result = await adminDeactivateAdmin(adminId)
      if ('error' in result) setError(result.error)
    })
  }

  return (
    <div className="flex items-center gap-2">
      {error && (
        <span className="text-[10px] text-error">{error}</span>
      )}
      {isActive && (
        <select
          defaultValue={currentRole}
          onChange={handleRoleChange}
          disabled={isPending}
          className="h-7 px-2 rounded-lg bg-surface-container border border-outline-variant/40 text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:opacity-60"
        >
          <option value="support_access">Suporte</option>
          <option value="full_access">Acesso total</option>
        </select>
      )}
      {isActive && (
        <button
          onClick={handleDeactivate}
          disabled={isPending}
          title="Desativar administrador"
          className="w-7 h-7 flex items-center justify-center rounded-lg text-error hover:bg-error/10 transition-colors disabled:opacity-50"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  )
}
