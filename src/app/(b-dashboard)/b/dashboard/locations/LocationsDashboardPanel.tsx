'use client'

import {
  Building2,
  CheckCircle2,
  Circle,
  Globe,
  Instagram,
  Map,
  MapPin,
  PencilLine,
  Phone,
  Plus,
  ShieldOff,
  Star,
  Trash2,
} from 'lucide-react'
import type { Location } from '@/lib/actions/locations'
import { locationAddressLine } from '@/lib/locations/display'
import { BListPageLayout, BListPageHero } from '@/components/dashboard/BListPageLayout'
import { PlanLimitUsageBar } from '@/components/plans/PlanLimitUsageBar'
import { ListViewModeToggle } from '@/components/dashboard/ListViewModeToggle'
import type { PlanResourceAddGate } from '@/lib/plans/types'
import { usePersistedViewMode } from '@/hooks/usePersistedViewMode'

const LOCATIONS_VIEW_STORAGE_KEY = 'klieen:b-dashboard:locations-view'

/* ── Helpers ─────────────────────────────────────────────────────── */

function sortLocations(locs: Location[]) {
  return [...locs].sort((a, b) => {
    if (a.is_main !== b.is_main) return a.is_main ? -1 : 1
    if (a.is_active !== b.is_active) return a.is_active ? -1 : 1
    return a.name.localeCompare(b.name, 'pt-BR')
  })
}

export { locationAddressLine } from '@/lib/locations/display'

type ProfileItem = { label: string; done: boolean }

function profileCompleteness(loc: Location): ProfileItem[] {
  return [
    { label: 'Endereço', done: !!(loc.address_street && loc.address_city) },
    { label: 'Telefone', done: !!loc.phone?.trim() },
    { label: 'Mapa', done: !!loc.google_maps_url?.trim() },
    { label: 'Redes', done: !!(loc.instagram || loc.facebook || loc.website) },
    { label: 'Capa', done: !!loc.cover_url },
  ]
}

/* ── Sub-components ───────────────────────────────────────────────── */

function StatCard({
  label,
  value,
  sub,
  accent,
}: {
  label: string
  value: string | number
  sub: string
  accent?: 'green' | 'amber'
}) {
  const colors = {
    green: 'border-green-600/20 bg-green-500/8 dark:bg-green-500/10',
    amber: 'border-amber-500/25 bg-amber-500/8 dark:bg-amber-500/10',
    default: 'border-outline-variant/30 bg-surface-container-lowest/80 dark:bg-surface-container-low/30',
  }
  const valueColors = {
    green: 'text-green-700 dark:text-green-300',
    amber: 'text-amber-700 dark:text-amber-300',
    default: 'text-on-surface dark:text-on-surface',
  }
  const c = accent ?? 'default'
  return (
    <div className={`rounded-2xl border p-4 ${colors[c]}`}>
      <p className="text-[10px] font-extrabold uppercase tracking-widest text-on-surface-variant/70">{label}</p>
      <p className={`mt-1.5 text-2xl font-bold tabular-nums leading-none ${valueColors[c]}`}>{value}</p>
      <p className="mt-1 text-[11px] text-on-surface-variant/80 leading-snug">{sub}</p>
    </div>
  )
}

function ProfileDots({ items, className = '' }: { items: ProfileItem[]; className?: string }) {
  const done = items.filter((i) => i.done).length
  return (
    <div
      className={`flex items-center gap-2 ${className}`.trim()}
    >
      <div className="flex items-center gap-1">
        {items.map((item) =>
          item.done ? (
            <CheckCircle2
              key={item.label}
              className="h-3.5 w-3.5 shrink-0 text-green-500 dark:text-green-400"
              aria-label={`${item.label}: preenchido`}
            />
          ) : (
            <Circle
              key={item.label}
              className="h-3.5 w-3.5 shrink-0 text-outline-variant/50"
              aria-label={`${item.label}: em aberto`}
            />
          ),
        )}
      </div>
      <p className="text-[10px] leading-none text-on-surface-variant/70">
        {done}/{items.length} campos
      </p>
    </div>
  )
}

type LocationItemHandlers = {
  canDelete: boolean
  pending: boolean
  onEdit: (loc: Location) => void
  onSetMain: (id: string) => void
  onRequestDeactivate: (loc: Location) => void
  onRequestDelete: (loc: Location) => void
  onActivate: (id: string, current: boolean) => void
}

function LocationThumbnail({ loc }: { loc: Location }) {
  return (
    <span
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-on-primary transition-opacity ${
        loc.is_active ? '' : 'opacity-60'
      }`}
      style={{ background: 'linear-gradient(135deg, #005061, #18697d)' }}
      aria-hidden
    >
      <MapPin className="h-4 w-4" />
    </span>
  )
}

function LocationMeta({ loc }: { loc: Location }) {
  const addr = locationAddressLine(loc)
  const hasSocial = loc.instagram || loc.facebook || loc.website
  const hasMaps = !!loc.google_maps_url?.trim()

  return (
    <>
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <h3 className="min-w-0 truncate text-sm font-bold text-on-surface dark:text-on-surface">{loc.name}</h3>
        {loc.is_main ? (
          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">
            <Star className="h-2.5 w-2.5" fill="currentColor" aria-hidden />
            Principal
          </span>
        ) : null}
        <span
          className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${
            loc.is_active
              ? 'bg-green-500/12 text-green-700 dark:text-green-300'
              : 'bg-surface-container-high text-on-surface-variant'
          }`}
        >
          {loc.is_active ? 'Ativa' : 'Inativa'}
        </span>
        {loc.booking_notifications_enabled === false ? (
          <span className="shrink-0 rounded-full bg-error/12 px-1.5 py-0.5 text-[9px] font-bold uppercase text-error">
            WhatsApp travado
          </span>
        ) : null}
      </div>
      <div className="mt-1.5 space-y-1">
        {addr ? (
          <p className="line-clamp-2 text-[11px] leading-relaxed text-on-surface-variant">{addr}</p>
        ) : (
          <p className="text-[11px] italic text-on-surface-variant/50">Endereço incompleto</p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          {loc.phone?.trim() ? (
            <span className="inline-flex items-center gap-1 text-[11px] text-on-surface-variant">
              <Phone className="h-3 w-3 shrink-0 opacity-60" aria-hidden />
              {loc.phone.trim()}
            </span>
          ) : null}
          <span
            className={`inline-flex items-center gap-1 text-[11px] ${
              hasMaps ? 'text-green-700 dark:text-green-400' : 'text-on-surface-variant/50'
            }`}
            title={hasMaps ? 'Google Maps configurado' : 'Google Maps não configurado'}
          >
            <Map className="h-3 w-3 shrink-0" aria-hidden />
            <span>{hasMaps ? 'Maps' : 'Maps —'}</span>
          </span>
          {hasSocial ? (
            <span className="inline-flex items-center gap-1 text-[11px] text-on-surface-variant">
              {loc.instagram ? (
                <Instagram className="h-3 w-3 shrink-0 opacity-60" aria-hidden />
              ) : (
                <Globe className="h-3 w-3 shrink-0 opacity-60" aria-hidden />
              )}
              <span className="opacity-75">Redes</span>
            </span>
          ) : null}
        </div>
      </div>
    </>
  )
}

function LocationItemActions({
  loc,
  canDelete,
  pending,
  onEdit,
  onSetMain,
  onRequestDeactivate,
  onRequestDelete,
  onActivate,
  compact = false,
}: LocationItemHandlers & { loc: Location; compact?: boolean }) {
  const btnPad = compact ? 'py-1.5' : 'py-2.5 sm:py-1.5'

  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={() => onEdit(loc)}
        className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-3 text-xs font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50 ${btnPad}`}
      >
        <PencilLine className="h-3.5 w-3.5 shrink-0" aria-hidden />
        Editar
      </button>

      {!loc.is_main ? (
        <button
          type="button"
          disabled={pending}
          onClick={() => onSetMain(loc.id)}
          className={`inline-flex cursor-pointer items-center gap-1 rounded-xl border border-amber-500/30 bg-amber-500/5 px-3 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-500/15 disabled:opacity-50 dark:text-amber-200 ${btnPad}`}
        >
          <Star className="h-3.5 w-3.5 shrink-0" aria-hidden />
          Principal
        </button>
      ) : null}

      {loc.is_active ? (
        <button
          type="button"
          disabled={pending}
          onClick={() => onRequestDeactivate(loc)}
          title="A unidade deixa de aparecer nos fluxos de agendamento"
          className={`inline-flex cursor-pointer items-center gap-1 rounded-xl border border-outline-variant/40 px-3 text-xs font-semibold text-on-surface-variant transition-colors hover:border-error/30 hover:bg-error/5 hover:text-error disabled:opacity-50 ${btnPad}`}
        >
          <ShieldOff className="h-3.5 w-3.5 shrink-0" aria-hidden />
          Desativar
        </button>
      ) : (
        <button
          type="button"
          disabled={pending}
          onClick={() => onActivate(loc.id, loc.is_active)}
          className={`inline-flex cursor-pointer items-center rounded-xl border border-primary/30 px-3 text-xs font-semibold text-primary transition-colors hover:bg-primary/8 disabled:opacity-50 ${btnPad}`}
        >
          Ativar
        </button>
      )}

      {canDelete ? (
        <button
          type="button"
          disabled={pending}
          onClick={() => onRequestDelete(loc)}
          title="Exclusão permanente — não pode ser desfeita"
          className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl px-3 text-xs font-semibold text-error/70 transition-colors hover:bg-error/8 hover:text-error disabled:opacity-50 sm:ml-auto ${btnPad}`}
        >
          <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
          Apagar
        </button>
      ) : null}
    </>
  )
}

function LocationCard({ loc, ...handlers }: LocationItemHandlers & { loc: Location }) {
  const profile = profileCompleteness(loc)

  return (
    <li
      className={`group relative flex flex-col overflow-hidden rounded-2xl border bg-surface-container-lowest transition-shadow hover:shadow-lg dark:bg-surface-container-low/30 ${
        loc.is_active
          ? 'border-outline-variant/30 shadow-[0_2px_12px_rgba(0,80,97,0.07)]'
          : 'border-outline-variant/20 opacity-80 shadow-sm'
      }`}
    >
      <div
        className={`h-0.5 w-full shrink-0 ${loc.is_active ? 'bg-green-500/60' : 'bg-outline-variant/30'}`}
        aria-hidden
      />

      <div className="flex flex-1 flex-col p-5">
        <div className="flex min-w-0 items-start gap-3">
          <LocationThumbnail loc={loc} />
          <div className="min-w-0 flex-1 pt-0.5">
            <LocationMeta loc={loc} />
          </div>
        </div>

        <ProfileDots items={profile} className="mt-3 border-t border-outline-variant/15 pt-3" />

        <div className="-mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
          <LocationItemActions loc={loc} {...handlers} />
        </div>
      </div>
    </li>
  )
}

function LocationListRow({ loc, ...handlers }: LocationItemHandlers & { loc: Location }) {
  const profile = profileCompleteness(loc)

  return (
    <li
      className={`rounded-xl border bg-surface-container-lowest transition-colors hover:border-primary/25 hover:bg-primary/[0.02] dark:bg-surface-container-low/30 ${
        loc.is_active ? 'border-outline-variant/35' : 'border-outline-variant/20 opacity-80'
      }`}
    >
      <div className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:gap-4 sm:p-4">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <LocationThumbnail loc={loc} />
          <div className="min-w-0 flex-1">
            <LocationMeta loc={loc} />
            <ProfileDots items={profile} className="mt-2" />
          </div>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-outline-variant/20 pt-3 sm:shrink-0 sm:border-t-0 sm:pt-0">
          <LocationItemActions loc={loc} {...handlers} compact />
        </div>
      </div>
    </li>
  )
}

/* ── Main component ───────────────────────────────────────────────── */

interface Props {
  locations: Location[]
  totalActive: number
  pending: boolean
  pageTitle?: string
  pageDescription?: string
  planGate: PlanResourceAddGate
  onAdd: () => void
  onEdit: (loc: Location) => void
  onSetMain: (id: string) => void
  onRequestDeactivate: (loc: Location) => void
  onRequestDelete: (loc: Location) => void
  onActivate: (id: string, currentActive: boolean) => void
}

function LocationsStatsGrid({
  totalActive,
  inactive,
  mainLoc,
}: {
  totalActive: number
  inactive: number
  mainLoc: Location | undefined
}) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
      <StatCard
        label="Ativas"
        value={totalActive}
        sub={totalActive === 1 ? 'em uso' : 'em uso nos fluxos'}
        accent="green"
      />
      <StatCard
        label="Inativas"
        value={inactive}
        sub={inactive === 0 ? 'todas ativas' : 'ocultas do agendamento'}
      />
      <div className="col-span-2 lg:col-span-1 rounded-xl border border-amber-500/25 bg-amber-500/8 dark:bg-amber-500/10 p-4">
        <p className="text-[10px] font-extrabold uppercase tracking-widest text-amber-700 dark:text-amber-300 flex items-center gap-1">
          <Star className="w-3 h-3" aria-hidden /> Principal
        </p>
        <p className="mt-1.5 text-sm font-bold text-on-surface dark:text-on-surface truncate leading-tight">
          {mainLoc?.name ?? '—'}
        </p>
        <p className="mt-1 text-[11px] text-on-surface-variant/80 leading-snug">
          Referência padrão do negócio
        </p>
      </div>
    </div>
  )
}

export function LocationsDashboardPanel({
  locations,
  totalActive,
  pending,
  pageTitle = 'Unidades do negócio',
  pageDescription,
  planGate,
  onAdd,
  onEdit,
  onSetMain,
  onRequestDeactivate,
  onRequestDelete,
  onActivate,
}: Props) {
  const total = locations.length
  const inactive = total - totalActive
  const mainLoc = locations.find(l => l.is_main)
  const ordered = sortLocations(locations)
  const { mode: viewMode, setMode: setViewMode, hydrated } = usePersistedViewMode(
    LOCATIONS_VIEW_STORAGE_KEY,
    'cards',
  )

  const itemHandlers: Omit<LocationItemHandlers, 'canDelete'> = {
    pending,
    onEdit,
    onSetMain,
    onRequestDeactivate,
    onRequestDelete,
    onActivate,
  }

  if (total === 0) {
    return (
      <div id="painel-unidades" className="scroll-mt-20 space-y-5">
        <BListPageHero
          title={pageTitle}
          description={pageDescription}
          icon={Building2}
          kicker="Presença física"
        />
        <section
          className="rounded-2xl border border-outline-variant/35 bg-surface-container-lowest/90 p-4 shadow-[0_2px_12px_rgba(0,80,97,0.05)] dark:border-outline-variant/25 dark:bg-surface-container-low/40 sm:p-5"
          aria-label="Resumo"
        >
          <h2 className="mb-3 text-[10px] font-extrabold uppercase tracking-widest text-on-surface-variant/75">
            Resumo
          </h2>
          <PlanLimitUsageBar label="Unidades" used={total} limit={planGate.limit} />
        </section>
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-outline-variant/40 bg-surface-container/20 dark:bg-surface-container/10 px-4 py-14 sm:px-8 sm:py-20 text-center">
          <span
            className="flex h-16 w-16 items-center justify-center rounded-2xl mb-5"
            style={{ background: 'linear-gradient(135deg, rgba(0,80,97,0.12), rgba(24,105,125,0.06))' }}
            aria-hidden
          >
            <Building2 className="w-8 h-8 text-primary" />
          </span>
          <h2 className="text-lg font-bold text-on-surface mb-2">Nenhuma unidade cadastrada</h2>
          <p className="text-sm text-on-surface-variant max-w-sm leading-relaxed mb-6">
            Unidades organizam filiais ou salas pelo endereço. Configure página pública, mapa, telefone e redes para cada uma.
          </p>
          <button
            type="button"
            onClick={onAdd}
            disabled={pending}
            className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-on-primary shadow-md hover:opacity-90 disabled:opacity-50 cursor-pointer"
            style={{ background: 'linear-gradient(135deg, #005061, #18697d)' }}
          >
            <Plus className="w-4 h-4" aria-hidden />
            Cadastrar primeira unidade
          </button>
        </div>
      </div>
    )
  }

  return (
    <BListPageLayout
      id="painel-unidades"
      title={pageTitle}
      description={pageDescription}
      ctaLabel="Nova unidade"
      onAdd={onAdd}
      pending={pending}
      listTitle="Unidades cadastradas"
      listCount={total}
      heroIcon={Building2}
      heroKicker="Presença física"
      stats={
        <div className="space-y-3">
          <PlanLimitUsageBar label="Unidades" used={total} limit={planGate.limit} />
          <LocationsStatsGrid totalActive={totalActive} inactive={inactive} mainLoc={mainLoc} />
        </div>
      }
      listToolbar={
        <ListViewModeToggle mode={viewMode} onChange={setViewMode} hydrated={hydrated} />
      }
    >
      {viewMode === 'list' ? (
        <ul className="flex flex-col gap-2" aria-label="Unidades cadastradas em lista">
          {ordered.map((loc) => (
            <LocationListRow key={loc.id} loc={loc} canDelete={total > 1} {...itemHandlers} />
          ))}
        </ul>
      ) : (
        <ul
          className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
          aria-label="Unidades cadastradas em cards"
        >
          {ordered.map((loc) => (
            <LocationCard key={loc.id} loc={loc} canDelete={total > 1} {...itemHandlers} />
          ))}
        </ul>
      )}
    </BListPageLayout>
  )
}
