'use client'

import { useActionState, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  CHANGELOG_ITEM_TYPES,
  CHANGELOG_TYPE_LABELS,
  type ChangelogItem,
  type ChangelogItemType,
  type ProductChangelogRelease,
} from '@/lib/changelog/types'
import { Loader2, Plus, Save, Trash2 } from 'lucide-react'

function emptyItem(): ChangelogItem {
  return { type: 'new', title: '', description: '' }
}

interface Props {
  release?: ProductChangelogRelease
  action: (
    prev: { error: string } | { success: true } | undefined,
    formData: FormData,
  ) => Promise<{ error: string } | { success: true } | { success: true; id: string }>
  redirectPath: string
}

export function ChangelogEditorForm({ release, action, redirectPath }: Props) {
  const [state, formAction, isPending] = useActionState(action, undefined)
  const router = useRouter()
  const [items, setItems] = useState<ChangelogItem[]>(
    release?.items?.length ? release.items : [emptyItem()],
  )

  useEffect(() => {
    if (state && 'success' in state) {
      router.push(redirectPath)
    }
  }, [state, router, redirectPath])

  function updateItem(index: number, patch: Partial<ChangelogItem>) {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)))
  }

  function removeItem(index: number) {
    setItems((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)))
  }

  function addItem() {
    setItems((prev) => [...prev, emptyItem()])
  }

  return (
    <form action={formAction} className="space-y-6">
      {release && <input type="hidden" name="id" value={release.id} />}
      <input type="hidden" name="items_json" value={JSON.stringify(items)} readOnly />

      {state && 'error' in state && (
        <div className="rounded-xl border border-error/30 bg-error-container/30 px-4 py-3 text-sm text-error">
          {state.error}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="version_label" className="text-sm font-semibold text-on-surface">
                Versão / patch
              </label>
              <input
                id="version_label"
                name="version_label"
                defaultValue={release?.version_label ?? ''}
                placeholder="Jul/2026 · Patch 1"
                className="h-11 w-full rounded-xl border border-outline-variant/40 bg-surface-container-low px-4 font-mono text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="tagline" className="text-sm font-semibold text-on-surface">
                Tagline
              </label>
              <input
                id="tagline"
                name="tagline"
                defaultValue={release?.tagline ?? ''}
                placeholder="Frase de impacto curta"
                className="h-11 w-full rounded-xl border border-outline-variant/40 bg-surface-container-low px-4 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="title" className="text-sm font-semibold text-on-surface">
              Título da release <span className="text-error">*</span>
            </label>
            <input
              id="title"
              name="title"
              required
              defaultValue={release?.title ?? ''}
              placeholder="Ex: Operação Ficha Clínica"
              className="h-11 w-full rounded-xl border border-outline-variant/40 bg-surface-container-low px-4 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="intro_markdown" className="text-sm font-semibold text-on-surface">
              Introdução (Markdown)
            </label>
            <textarea
              id="intro_markdown"
              name="intro_markdown"
              defaultValue={release?.intro_markdown ?? ''}
              rows={4}
              placeholder="Texto introdutório estilo patch notes…"
              className="w-full resize-y rounded-xl border border-outline-variant/40 bg-surface-container-low px-4 py-3 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-on-surface">
                Novidades <span className="text-error">*</span>
              </p>
              <button
                type="button"
                onClick={addItem}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/20"
              >
                <Plus className="h-3.5 w-3.5" />
                Adicionar item
              </button>
            </div>

            <div className="space-y-3">
              {items.map((item, index) => (
                <div
                  key={index}
                  className="rounded-2xl border border-outline-variant/30 bg-surface-container-low p-4 space-y-3"
                >
                  <div className="flex items-start gap-2">
                    <select
                      value={item.type}
                      onChange={(e) =>
                        updateItem(index, { type: e.target.value as ChangelogItemType })
                      }
                      className="cursor-pointer h-10 shrink-0 rounded-xl border border-outline-variant/40 bg-surface px-3 text-xs font-semibold uppercase tracking-wide text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
                    >
                      {CHANGELOG_ITEM_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {CHANGELOG_TYPE_LABELS[t]}
                        </option>
                      ))}
                    </select>
                    <input
                      value={item.title}
                      onChange={(e) => updateItem(index, { title: e.target.value })}
                      placeholder="Título do item"
                      className="h-10 min-w-0 flex-1 rounded-xl border border-outline-variant/40 bg-surface px-3 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40"
                    />
                    <button
                      type="button"
                      onClick={() => removeItem(index)}
                      disabled={items.length <= 1}
                      title="Remover item"
                      className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-error transition-colors hover:bg-error-container/20 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <textarea
                    value={item.description ?? ''}
                    onChange={(e) => updateItem(index, { description: e.target.value })}
                    rows={2}
                    placeholder="Descrição opcional"
                    className="w-full resize-y rounded-xl border border-outline-variant/40 bg-surface px-3 py-2 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                  <input
                    value={item.href ?? ''}
                    onChange={(e) => updateItem(index, { href: e.target.value })}
                    placeholder="Link interno opcional (ex: /p/dashboard/session)"
                    className="h-10 w-full rounded-xl border border-outline-variant/40 bg-surface px-3 font-mono text-xs text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-5">
          <div className="space-y-3 rounded-2xl border border-outline-variant/40 bg-surface-container-low p-4">
            <p className="text-sm font-semibold text-on-surface">Publicação</p>
            <label className="flex cursor-pointer items-center gap-3">
              <input type="hidden" name="is_published" value="false" />
              <input
                type="checkbox"
                name="is_published"
                value="true"
                defaultChecked={release?.is_published ?? false}
                onChange={(e) => {
                  const hidden = e.target.previousElementSibling as HTMLInputElement
                  hidden.disabled = e.target.checked
                }}
                className="h-4 w-4 cursor-pointer rounded accent-primary"
              />
              <span className="text-sm text-on-surface-variant">Publicar release</span>
            </label>
            <p className="text-xs text-outline">
              Rascunhos ficam visíveis só no admin. Publique quando aprovar o texto.
            </p>
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {isPending ? 'Salvando…' : 'Salvar release'}
          </button>
        </div>
      </div>
    </form>
  )
}
