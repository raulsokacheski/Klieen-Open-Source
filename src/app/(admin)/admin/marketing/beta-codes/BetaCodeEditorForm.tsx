'use client'

import { useActionState, useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Save, Sparkles } from 'lucide-react'
import { PLAN_CATALOG_LIST } from '@/lib/plans/catalog'
import { generateBetaCodeSuggestion } from '@/lib/actions/admin-beta-codes'

interface Props {
  action: (
    prev: { error: string } | { success: true } | undefined,
    formData: FormData,
  ) => Promise<{ error: string } | { success: true }>
  redirectPath: string
}

export function BetaCodeEditorForm({ action, redirectPath }: Props) {
  const [state, formAction, isPending] = useActionState(action, undefined)
  const router = useRouter()
  const [code, setCode] = useState('')
  const [isGenerating, startGenerate] = useTransition()

  useEffect(() => {
    if (state && 'success' in state) {
      router.push(redirectPath)
    }
  }, [state, router, redirectPath])

  function handleGenerate() {
    startGenerate(async () => {
      const generated = await generateBetaCodeSuggestion()
      setCode(generated)
    })
  }

  return (
    <form action={formAction} className="mx-auto max-w-2xl space-y-6">
      {state && 'error' in state && (
        <div className="rounded-xl border border-error/30 bg-error-container/30 px-4 py-3 text-sm text-error">
          {state.error}
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="code" className="text-sm font-semibold text-on-surface">
          Código <span className="text-error">*</span>
        </label>
        <div className="flex gap-2">
          <input
            id="code"
            name="code"
            required
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="BETA2026"
            className="h-11 min-w-0 flex-1 rounded-xl border border-outline-variant/40 bg-surface-container-low px-4 font-mono text-sm uppercase text-on-surface placeholder:normal-case placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
          <button
            type="button"
            onClick={handleGenerate}
            disabled={isGenerating}
            className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-outline-variant/40 px-4 text-sm font-semibold text-on-surface hover:bg-surface-container-low disabled:opacity-60"
          >
            {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            Gerar
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="plan_slug" className="text-sm font-semibold text-on-surface">
          Plano a aplicar <span className="text-error">*</span>
        </label>
        <select
          id="plan_slug"
          name="plan_slug"
          required
          defaultValue="pro"
          className="h-11 w-full rounded-xl border border-outline-variant/40 bg-surface-container-low px-4 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
        >
          {PLAN_CATALOG_LIST.map((p) => (
            <option key={p.slug} value={p.slug}>
              {p.name}
            </option>
          ))}
        </select>
        <p className="text-xs text-outline">Aplicado ao criar o primeiro negócio do usuário.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="plan_expires_at" className="text-sm font-semibold text-on-surface">
            Validade do plano
          </label>
          <input
            id="plan_expires_at"
            name="plan_expires_at"
            type="datetime-local"
            className="h-11 w-full rounded-xl border border-outline-variant/40 bg-surface-container-low px-4 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
          <p className="text-xs text-outline">Vazio = sem prazo na assinatura.</p>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="code_expires_at" className="text-sm font-semibold text-on-surface">
            Validade do código
          </label>
          <input
            id="code_expires_at"
            name="code_expires_at"
            type="datetime-local"
            className="h-11 w-full rounded-xl border border-outline-variant/40 bg-surface-container-low px-4 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
          <p className="text-xs text-outline">Vazio = código não expira se não usado.</p>
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="admin_notes" className="text-sm font-semibold text-on-surface">
          Observação interna
        </label>
        <textarea
          id="admin_notes"
          name="admin_notes"
          rows={3}
          placeholder="Ex.: Cliente indicado na feira de ótica — SP"
          className="w-full rounded-xl border border-outline-variant/40 bg-surface-container-low px-4 py-3 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40"
        />
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-on-primary hover:opacity-90 disabled:opacity-60"
      >
        {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        Criar código beta
      </button>
    </form>
  )
}
