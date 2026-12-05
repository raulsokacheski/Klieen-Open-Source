'use client'

import { useActionState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import type { HelpArticle, HelpArticleFormData } from '@/lib/actions/help-articles'
import { Loader2, Save } from 'lucide-react'

const CATEGORIES = [
  'Geral',
  'Primeiros Passos',
  'Agendamentos',
  'Configurações da Clínica',
  'Serviços e Profissionais',
  'Notificações e Lembretes',
  'Pagamentos e Planos',
  'Conta e Segurança',
]

interface Props {
  article?: HelpArticle
  action: (
    prev: { error: string } | { success: true } | undefined,
    formData: FormData
  ) => Promise<{ error: string } | { success: true } | { success: true; id: string }>
  redirectPath: string
}

export function ArticleEditorForm({ article, action, redirectPath }: Props) {
  const [state, formAction, isPending] = useActionState(action, undefined)
  const router = useRouter()
  const titleRef = useRef<HTMLInputElement>(null)

  // Auto-generate slug from title (only for new articles)
  function handleTitleChange(e: React.ChangeEvent<HTMLInputElement>) {
    if (article) return // don't auto-overwrite slug on edit
    const slugInput = document.getElementById('slug') as HTMLInputElement | null
    if (!slugInput) return
    const slug = e.target.value
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 100)
    slugInput.value = slug
  }

  useEffect(() => {
    if (state && 'success' in state) {
      router.push(redirectPath)
    }
  }, [state, router, redirectPath])

  return (
    <form action={formAction} className="space-y-6">
      {article && <input type="hidden" name="id" value={article.id} />}

      {/* Error banner */}
      {state && 'error' in state && (
        <div className="rounded-xl bg-error-container/30 border border-error/30 px-4 py-3 text-sm text-error">
          {state.error}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Left: main content */}
        <div className="lg:col-span-2 space-y-5">
          {/* Title */}
          <div className="space-y-1.5">
            <label htmlFor="title" className="text-sm font-semibold text-on-surface">
              Título <span className="text-error">*</span>
            </label>
            <input
              ref={titleRef}
              id="title"
              name="title"
              required
              defaultValue={article?.title ?? ''}
              onChange={handleTitleChange}
              placeholder="Ex: Como criar meu primeiro agendamento"
              className="w-full h-11 px-4 rounded-xl bg-surface-container-low border border-outline-variant/40 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>

          {/* Excerpt */}
          <div className="space-y-1.5">
            <label htmlFor="excerpt" className="text-sm font-semibold text-on-surface">
              Resumo
            </label>
            <input
              id="excerpt"
              name="excerpt"
              defaultValue={article?.excerpt ?? ''}
              placeholder="Breve descrição do artigo (aparece na listagem)"
              className="w-full h-11 px-4 rounded-xl bg-surface-container-low border border-outline-variant/40 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>

          {/* Content */}
          <div className="space-y-1.5">
            <label htmlFor="content" className="text-sm font-semibold text-on-surface">
              Conteúdo <span className="text-error">*</span>
            </label>
            <p className="text-xs text-outline">Suporta Markdown: **negrito**, *itálico*, ## título, - lista, `código`</p>
            <textarea
              id="content"
              name="content"
              required
              defaultValue={article?.content ?? ''}
              rows={20}
              placeholder="Escreva o conteúdo do artigo aqui…"
              className="w-full px-4 py-3 rounded-xl bg-surface-container-low border border-outline-variant/40 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40 font-mono resize-y"
            />
          </div>
        </div>

        {/* Right: metadata */}
        <div className="space-y-5">
          {/* Publish toggle */}
          <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-low p-4 space-y-3">
            <p className="text-sm font-semibold text-on-surface">Publicação</p>
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="hidden"
                name="is_published"
                value="false"
              />
              <input
                type="checkbox"
                name="is_published"
                value="true"
                defaultChecked={article?.is_published ?? false}
                onChange={(e) => {
                  // keep the hidden input in sync: when checkbox is checked,
                  // the form will have both values but server reads last one
                  // — we handle this in extractFormPayload via 'true' check
                  const hidden = e.target.previousElementSibling as HTMLInputElement
                  hidden.disabled = e.target.checked
                }}
                className="h-4 w-4 rounded accent-primary cursor-pointer"
              />
              <span className="text-sm text-on-surface-variant">Publicar artigo</span>
            </label>
            <p className="text-xs text-outline">
              Artigos não publicados são rascunhos e não aparecem para os usuários.
            </p>
          </div>

          {/* Slug */}
          <div className="space-y-1.5">
            <label htmlFor="slug" className="text-sm font-semibold text-on-surface">
              Slug (URL) <span className="text-error">*</span>
            </label>
            <div className="flex items-center gap-1 rounded-xl border border-outline-variant/40 bg-surface-container-low px-3 focus-within:ring-2 focus-within:ring-primary/40">
              <span className="text-xs text-outline shrink-0">/ajuda/</span>
              <input
                id="slug"
                name="slug"
                required
                defaultValue={article?.slug ?? ''}
                placeholder="meu-artigo"
                className="flex-1 h-11 bg-transparent text-sm text-on-surface placeholder:text-outline focus:outline-none"
              />
            </div>
            <p className="text-xs text-outline">Somente letras minúsculas, números e hífens.</p>
          </div>

          {/* Category */}
          <div className="space-y-1.5">
            <label htmlFor="category" className="text-sm font-semibold text-on-surface">
              Categoria
            </label>
            <select
              id="category"
              name="category"
              defaultValue={article?.category ?? 'Geral'}
              className="cursor-pointer w-full h-11 px-4 rounded-xl bg-surface-container-low border border-outline-variant/40 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={isPending}
            className="cursor-pointer w-full flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-on-primary hover:opacity-90 transition-opacity disabled:opacity-60"
          >
            {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {isPending ? 'Salvando…' : 'Salvar artigo'}
          </button>
        </div>
      </div>
    </form>
  )
}
