'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Trash2 } from 'lucide-react'

import { adminClearMonitoringLogs } from '@/lib/actions/monitoring'

export function ClearMonitoringLogsButton() {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [message, setMessage] = useState<string | null>(null)

  function handleClear() {
    if (
      !window.confirm(
        'Apagar todos os logs de monitoramento? Esta ação não pode ser desfeita.',
      )
    ) {
      return
    }

    setMessage(null)
    startTransition(async () => {
      const result = await adminClearMonitoringLogs()
      if ('error' in result) {
        setMessage(result.error)
        return
      }
      setMessage(`${result.deleted.toLocaleString('pt-BR')} registro(s) removido(s).`)
      router.refresh()
    })
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <button
        type="button"
        onClick={handleClear}
        disabled={pending}
        className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-error/30 bg-error/10 px-4 py-2.5 text-xs font-semibold text-error transition hover:bg-error/15 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Trash2 className="h-4 w-4" />
        {pending ? 'Apagando…' : 'Apagar todos os logs'}
      </button>
      {message ? <p className="text-xs text-on-surface-variant">{message}</p> : null}
    </div>
  )
}
