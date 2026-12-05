import { CHANGELOG_TYPE_LABELS, type ChangelogItemType } from '@/lib/changelog/types'
import { MinusCircle, Sparkles, Wrench, Zap } from 'lucide-react'
import Link from 'next/link'
import type { LucideIcon } from 'lucide-react'

export const CHANGELOG_TYPE_META: Record<
  ChangelogItemType,
  { label: string; icon: LucideIcon; accent: string; border: string; bg: string }
> = {
  new: {
    label: CHANGELOG_TYPE_LABELS.new,
    icon: Sparkles,
    accent: 'text-amber-600 dark:text-amber-400',
    border: 'border-amber-500/30',
    bg: 'bg-amber-500/10',
  },
  improved: {
    label: CHANGELOG_TYPE_LABELS.improved,
    icon: Zap,
    accent: 'text-sky-600 dark:text-sky-400',
    border: 'border-sky-500/30',
    bg: 'bg-sky-500/10',
  },
  fixed: {
    label: CHANGELOG_TYPE_LABELS.fixed,
    icon: Wrench,
    accent: 'text-on-surface-variant',
    border: 'border-outline-variant/40',
    bg: 'bg-surface-container-high/60',
  },
  removed: {
    label: CHANGELOG_TYPE_LABELS.removed,
    icon: MinusCircle,
    accent: 'text-error/80',
    border: 'border-error/25',
    bg: 'bg-error-container/15',
  },
}

export function formatChangelogDate(iso: string | null): string {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })
}
