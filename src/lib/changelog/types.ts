export type ChangelogItemType = 'new' | 'improved' | 'fixed' | 'removed'

export interface ChangelogItem {
  type: ChangelogItemType
  title: string
  description?: string
  href?: string
}

export interface ProductChangelogRelease {
  id: string
  version_label: string
  title: string
  tagline: string
  intro_markdown: string
  items: ChangelogItem[]
  is_published: boolean
  published_at: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface ChangelogReleaseFormData {
  version_label: string
  title: string
  tagline: string
  intro_markdown: string
  items: ChangelogItem[]
  is_published: boolean
}

export const CHANGELOG_ITEM_TYPES: ChangelogItemType[] = ['new', 'improved', 'fixed', 'removed']

export const CHANGELOG_TYPE_LABELS: Record<ChangelogItemType, string> = {
  new: 'Novidade',
  improved: 'Melhoria',
  fixed: 'Correção',
  removed: 'Removido',
}
