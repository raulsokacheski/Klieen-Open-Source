import type { ProductChangelogRelease } from '@/lib/changelog/types'
import { renderMinimalMarkdown } from '@/lib/markdown/render-minimal'
import { ChangelogCategorySection } from './ChangelogCategorySection'
import { formatChangelogDate } from './changelog-styles'
import { Sparkles } from 'lucide-react'

interface Props {
  release: ProductChangelogRelease
}

export function ChangelogReleaseHero({ release }: Props) {
  const introHtml = release.intro_markdown.trim()
    ? renderMinimalMarkdown(release.intro_markdown)
    : null

  return (
    <article className="relative overflow-hidden rounded-3xl border border-primary/20 shadow-lg">
      <div
        className="absolute inset-0 opacity-90"
        style={{
          background:
            'linear-gradient(135deg, rgba(0,40,50,0.95) 0%, rgba(0,80,97,0.85) 45%, rgba(24,105,125,0.75) 100%)',
        }}
        aria-hidden
      />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(255,255,255,0.08),transparent_45%)]" aria-hidden />
      <div className="relative px-6 py-8 sm:px-8 sm:py-10">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-white/90">
            <Sparkles className="h-3 w-3" />
            Patch Notes
          </span>
          {release.version_label ? (
            <span className="font-mono text-xs text-white/70">{release.version_label}</span>
          ) : null}
          {release.published_at ? (
            <span className="text-xs text-white/60">{formatChangelogDate(release.published_at)}</span>
          ) : null}
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-4xl">{release.title}</h1>
        {release.tagline ? (
          <p className="mt-2 max-w-2xl text-base text-white/80 sm:text-lg">{release.tagline}</p>
        ) : null}
        {introHtml ? (
          <div
            className="changelog-intro mt-5 max-w-3xl text-sm leading-relaxed text-white/75 [&_strong]:text-white [&_a]:text-white [&_h2]:text-white [&_h3]:text-white"
            dangerouslySetInnerHTML={{ __html: introHtml }}
          />
        ) : null}
      </div>
      <div className="relative border-t border-white/10 bg-surface-container-lowest px-6 py-6 dark:bg-surface-container sm:px-8">
        <ChangelogCategorySection items={release.items} />
      </div>
    </article>
  )
}
