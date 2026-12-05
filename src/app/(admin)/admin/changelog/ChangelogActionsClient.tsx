'use client'

import { useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  deleteRelease,
  togglePublishRelease,
} from '@/lib/actions/product-changelog'
import type { ProductChangelogRelease } from '@/lib/changelog/types'
import { Edit2, Trash2, Eye, EyeOff, ExternalLink } from 'lucide-react'

interface Props {
  release: ProductChangelogRelease
  variant?: 'default' | 'comfortable'
}

const actionBtn =
  'inline-flex cursor-pointer items-center justify-center rounded-xl text-on-surface-variant transition-colors disabled:opacity-50'

export function ChangelogActionsClient({ release, variant = 'default' }: Props) {
  const [isPending, startTransition] = useTransition()
  const router = useRouter()

  function handleTogglePublish() {
    startTransition(async () => {
      await togglePublishRelease(release.id, !release.is_published)
      router.refresh()
    })
  }

  function handleDelete() {
    if (!confirm(`Deletar "${release.title}"? Esta ação não pode ser desfeita.`)) return
    startTransition(async () => {
      await deleteRelease(release.id)
      router.refresh()
    })
  }

  const pad =
    variant === 'comfortable'
      ? 'h-11 min-w-11 gap-0 px-0 hover:bg-surface-container-highest/80'
      : 'h-8 w-8 p-0 hover:bg-surface-container-highest'

  return (
    <div
      className={
        variant === 'comfortable'
          ? 'flex flex-wrap items-stretch gap-2 sm:justify-end'
          : 'flex items-center justify-end gap-1'
      }
    >
      {release.is_published && (
        <a
          href="/p/dashboard/novidades"
          target="_blank"
          rel="noopener noreferrer"
          title="Ver release publicada"
          className={`${actionBtn} ${pad} border border-outline-variant/30 bg-surface-container-high/50 hover:border-primary/30 hover:text-primary dark:bg-surface-container-high/30`}
        >
          <ExternalLink className="h-4 w-4" />
        </a>
      )}
      <button
        type="button"
        onClick={handleTogglePublish}
        disabled={isPending}
        title={release.is_published ? 'Despublicar' : 'Publicar'}
        className={`${actionBtn} ${pad} border border-outline-variant/30 bg-surface-container-high/50 hover:border-primary/30 dark:bg-surface-container-high/30`}
      >
        {release.is_published ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
      <Link
        href={`/admin/changelog/${release.id}/edit`}
        title="Editar"
        className={`${actionBtn} ${pad} border border-outline-variant/30 bg-surface-container-high/50 hover:border-primary/30 dark:bg-surface-container-high/30`}
      >
        <Edit2 className="h-4 w-4" />
      </Link>
      <button
        type="button"
        onClick={handleDelete}
        disabled={isPending}
        title="Deletar"
        className={`${actionBtn} ${pad} border border-error/25 text-error hover:bg-error-container/25`}
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  )
}
