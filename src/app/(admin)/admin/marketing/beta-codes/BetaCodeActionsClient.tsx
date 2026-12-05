'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Ban } from 'lucide-react'
import { deactivateBetaAccessCode } from '@/lib/actions/admin-beta-codes'

export function BetaCodeActionsClient({
  codeId,
  status,
}: {
  codeId: string
  status: string
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  if (status !== 'available') return null

  function handleDeactivate() {
    if (!confirm('Desativar este código? Ele não poderá mais ser usado.')) return
    startTransition(async () => {
      const result = await deactivateBetaAccessCode(codeId)
      if (result?.error) {
        alert(result.error)
        return
      }
      router.refresh()
    })
  }

  return (
    <button
      type="button"
      onClick={handleDeactivate}
      disabled={isPending}
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-outline-variant/40 px-2.5 py-1.5 text-xs font-semibold text-outline hover:bg-surface-container-low disabled:opacity-60"
    >
      {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Ban className="h-3.5 w-3.5" />}
      Desativar
    </button>
  )
}
