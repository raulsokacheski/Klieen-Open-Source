'use client'

import { useState } from 'react'
import type { ProductChangelogRelease } from '@/lib/changelog/types'
import { renderMinimalMarkdown } from '@/lib/markdown/render-minimal'
import { ChangelogCategorySection } from './ChangelogCategorySection'
import { formatChangelogDate } from './changelog-styles'
import { ChevronDown } from 'lucide-react'

interface Props {
  releases: ProductChangelogRelease[]
}

export function ChangelogTimeline({ releases }: Props) {
  const [openId, setOpenId] = useState<string | null>(releases[0]?.id ?? null)

  if (releases.length === 0) return null

  return (
    <section className="space-y-3">
      <h2 className="px-1 text-xs font-bold uppercase tracking-[0.18em] text-on-surface-variant">
        Releases anteriores
      </h2>
      <div className="space-y-2">
        {releases.map((release) => {
          const isOpen = openId === release.id
          const introHtml = release.intro_markdown.trim()
            ? renderMinimalMarkdown(release.intro_markdown)
            : null
          return (
            <article
              key={release.id}
              className="overflow-hidden rounded-2xl border border-outline-variant/30 bg-surface-container-lowest shadow-sm dark:bg-surface-container"
            >
              <button
                type="button"
                onClick={() => setOpenId(isOpen ? null : release.id)}
                className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-surface-container-high/40"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {release.version_label ? (
                      <span className="font-mono text-[11px] text-outline">{release.version_label}</span>
                    ) : null}
                    {release.published_at ? (
                      <span className="text-[11px] text-on-surface-variant">
                        {formatChangelogDate(release.published_at)}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 truncate font-semibold text-on-surface">{release.title}</p>
                  {release.tagline && !isOpen ? (
                    <p className="mt-0.5 truncate text-xs text-on-surface-variant">{release.tagline}</p>
                  ) : null}
                </div>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-on-surface-variant transition-transform ${isOpen ? 'rotate-180' : ''}`}
                />
              </button>
              {isOpen ? (
                <div className="border-t border-outline-variant/20 px-5 py-4">
                  {release.tagline ? (
                    <p className="mb-3 text-sm text-on-surface-variant">{release.tagline}</p>
                  ) : null}
                  {introHtml ? (
                    <div
                      className="mb-4 text-sm leading-relaxed text-on-surface-variant"
                      dangerouslySetInnerHTML={{ __html: introHtml }}
                    />
                  ) : null}
                  <ChangelogCategorySection items={release.items} compact />
                </div>
              ) : null}
            </article>
          )
        })}
      </div>
    </section>
  )
}
