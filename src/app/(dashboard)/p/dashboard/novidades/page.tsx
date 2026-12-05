import { redirect } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/db-client/server'
import { getPublishedReleases } from '@/lib/actions/product-changelog'
import { getPDashboardScope } from '@/lib/dashboard/p-dashboard-scope'
import { redirectIfNoPDashboardScope } from '@/lib/dashboard/p-dashboard-route-guards'
import { ChangelogReleaseHero } from '@/components/changelog/ChangelogReleaseHero'
import { ChangelogTimeline } from '@/components/changelog/ChangelogTimeline'
import { ChangelogSeenMarker } from '@/components/changelog/ChangelogSeenMarker'
import { ArrowLeft, Sparkles } from 'lucide-react'

export const metadata = { title: 'Novidades — KLIEEN' }

export default async function NovidadesPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const scope = await getPDashboardScope()
  redirectIfNoPDashboardScope(scope)

  const releases = await getPublishedReleases()
  const [latest, ...older] = releases

  return (
    <div className="space-y-6">
      <ChangelogSeenMarker />

      <div className="flex items-start gap-3">
        <Link
          href="/p/dashboard/help"
          className="mt-0.5 inline-flex cursor-pointer items-center gap-1 rounded-xl px-2 py-1.5 text-xs font-medium text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Ajuda
        </Link>
      </div>

      <header className="px-1">
        <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1">
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-primary">
            Novidades do KLIEEN
          </span>
        </div>
        <h1 className="text-xl font-bold text-on-surface sm:text-2xl">Patch Notes</h1>
        <p className="mt-1 text-sm text-on-surface-variant">
          Tudo de novo no sistema — no estilo das suas atualizações favoritas.
        </p>
      </header>

      {latest ? (
        <>
          <ChangelogReleaseHero release={latest} />
          {older.length > 0 ? <ChangelogTimeline releases={older} /> : null}
        </>
      ) : (
        <div className="rounded-2xl border border-dashed border-outline-variant/40 bg-surface-container-low px-6 py-12 text-center">
          <Sparkles className="mx-auto h-8 w-8 text-outline" />
          <p className="mt-3 text-sm font-medium text-on-surface">Nenhuma novidade publicada ainda</p>
          <p className="mt-1 text-xs text-on-surface-variant">
            Quando houver uma release, ela aparecerá aqui.
          </p>
        </div>
      )}
    </div>
  )
}
