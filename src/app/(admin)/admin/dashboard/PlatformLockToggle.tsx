'use client'

import { useState, useTransition } from 'react'
import { Loader2, Check, AlertCircle } from 'lucide-react'
import { setSimplifiedPublicPageEnabled } from '@/lib/actions/admin-platform'

export function PlatformLockToggle({ initialEnabled }: { initialEnabled: boolean }) {
  const [enabled, setEnabled] = useState(initialEnabled)
  const [status, setStatus] = useState<'idle' | 'saved' | 'error'>('idle')
  const [isPending, startTransition] = useTransition()

  function toggle() {
    const next = !enabled
    setEnabled(next)
    setStatus('idle')
    startTransition(async () => {
      const result = await setSimplifiedPublicPageEnabled(next)
      if (result?.error) {
        setEnabled(!next) // reverte
        setStatus('error')
        return
      }
      setStatus('saved')
    })
  }

  return (
    <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-low p-4 dark:bg-surface-container sm:p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-on-surface">Página pública simplificada</p>
          <p className="mt-1 text-xs leading-relaxed text-outline">
            Quando <strong>ligada</strong>, os visitantes veem a nova página de agendamento.
            Quando <strong>desligada</strong>, vão direto à marcação de horário e a edição
            da página some do painel dos clientes.
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Ativar página pública simplificada"
          onClick={toggle}
          disabled={isPending}
          className={[
            'relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors',
            enabled ? 'bg-primary' : 'bg-outline-variant',
            isPending ? 'opacity-60' : '',
          ].join(' ')}
        >
          <span
            className={[
              'inline-flex h-5 w-5 items-center justify-center rounded-full bg-surface-container-lowest shadow transition-transform',
              enabled ? 'translate-x-6' : 'translate-x-1',
            ].join(' ')}
          >
            {isPending && <Loader2 className="h-3 w-3 animate-spin text-primary" />}
          </span>
        </button>
      </div>

      <div className="mt-3 flex items-center gap-3 text-xs">
        <span
          className={[
            'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-bold uppercase tracking-wide',
            enabled
              ? 'bg-primary/10 text-primary'
              : 'bg-outline/10 text-outline',
          ].join(' ')}
        >
          {enabled ? 'Liberada' : 'Travada (redireciona p/ agendamento)'}
        </span>
        {status === 'saved' && !isPending && (
          <span className="inline-flex items-center gap-1 text-tertiary">
            <Check className="h-3.5 w-3.5" />
            Salvo
          </span>
        )}
        {status === 'error' && (
          <span className="inline-flex items-center gap-1 text-error">
            <AlertCircle className="h-3.5 w-3.5" />
            Erro ao salvar
          </span>
        )}
      </div>
    </div>
  )
}
