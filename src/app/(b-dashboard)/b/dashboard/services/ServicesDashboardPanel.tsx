'use client'

import {
  BriefcaseBusiness,
  Clock,
  PencilLine,
  Plus,
  Power,
  Trash2,
  UserCircle2,
} from 'lucide-react'
import Image from 'next/image'
import { BListPageLayout, BListPageHero } from '@/components/dashboard/BListPageLayout'
import { ListViewModeToggle } from '@/components/dashboard/ListViewModeToggle'
import { usePersistedViewMode } from '@/hooks/usePersistedViewMode'
import type { Service } from './ServicesManager'
import type { Location } from '@/lib/actions/locations'
import { formatServiceLocationBadge } from '@/lib/booking/service-location-scope'
import { MapPin } from 'lucide-react'

const SERVICES_VIEW_STORAGE_KEY = 'klieen:b-dashboard:services-view'

/* ── Helpers ─────────────────────────────────────────────────────── */

export function formatPrice(cents: number) {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function durationLabel(min: number) {
  const h = Math.floor(min / 60)
  const m = min % 60
  if (h > 0 && m > 0) return `${h}h ${m}min`
  if (h > 0) return `${h}h`
  return `${m}min`
}

function sortServices(list: Service[]) {
  return [...list].sort((a, b) => {
    if (a.is_active !== b.is_active) return a.is_active ? -1 : 1
    return a.name.localeCompare(b.name, 'pt-BR')
  })
}

function professionalTagLabel(count: number) {
  if (count === 1) return '1 profissional'
  return `${count} profissionais`
}

type ServiceItemHandlers = {
  pending: boolean
  onEdit: (s: Service) => void
  onRequestDeactivate: (s: Service) => void
  onRequestDelete: (s: Service) => void
  onActivate: (id: string) => void
}

function ServiceItemActions({
  service,
  pending,
  onEdit,
  onRequestDeactivate,
  onRequestDelete,
  onActivate,
  compact = false,
}: ServiceItemHandlers & { service: Service; compact?: boolean }) {
  const btnPad = compact ? 'py-1.5' : 'py-2.5 sm:py-1.5'

  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={() => onEdit(service)}
        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-3 text-xs font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50 ${btnPad}`}
      >
        <PencilLine className="h-3.5 w-3.5 shrink-0" aria-hidden />
        Editar
      </button>

      {service.is_active ? (
        <button
          type="button"
          disabled={pending}
          onClick={() => onRequestDeactivate(service)}
          title="O serviço deixa de aparecer na agenda"
          className={`inline-flex cursor-pointer items-center gap-1 rounded-xl border border-outline-variant/40 px-3 text-xs font-semibold text-on-surface-variant transition-colors hover:border-error/30 hover:bg-error/5 hover:text-error disabled:opacity-50 ${btnPad}`}
        >
          <Power className="h-3.5 w-3.5 shrink-0" aria-hidden />
          Desativar
        </button>
      ) : (
        <button
          type="button"
          disabled={pending}
          onClick={() => onActivate(service.id)}
          className={`inline-flex cursor-pointer items-center gap-1 rounded-xl border border-primary/30 px-3 text-xs font-semibold text-primary transition-colors hover:bg-primary/8 disabled:opacity-50 ${btnPad}`}
        >
          <Power className="h-3.5 w-3.5 shrink-0" aria-hidden />
          Ativar
        </button>
      )}

      <button
        type="button"
        disabled={pending}
        onClick={() => onRequestDelete(service)}
        title="Exclusão permanente — não pode ser desfeita"
        className={`inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 text-xs font-semibold text-error/70 transition-colors hover:bg-error/8 hover:text-error disabled:opacity-50 sm:ml-auto ${btnPad}`}
      >
        <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
        Excluir
      </button>
    </>
  )
}

function ServiceMeta({ service, locations }: { service: Service; locations: Location[] }) {
  const profCount = service.professional_count ?? 0
  const hasProfessional = profCount > 0
  const locationNameById = new Map(locations.map(l => [l.id, l.name]))
  const locationIds =
    service.location_ids?.length > 0
      ? service.location_ids
      : service.location_id
        ? [service.location_id]
        : []
  const locationBadge = formatServiceLocationBadge(locationIds, locationNameById)

  return (
    <>
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <h3 className="min-w-0 truncate text-sm font-bold text-on-surface dark:text-on-surface">
          {service.name}
        </h3>
        {locationBadge ? (
          <span
            className="inline-flex shrink-0 items-center rounded-full bg-secondary-container/80 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-on-secondary-container"
            title={locationBadge.title}
          >
            {locationBadge.label}
          </span>
        ) : null}
        <span
          className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${
            service.is_active
              ? 'bg-green-500/12 text-green-700 dark:text-green-300'
              : 'bg-surface-container-high text-on-surface-variant'
          }`}
        >
          {service.is_active ? 'Ativo' : 'Inativo'}
        </span>
        {service.show_on_public_page === false ? (
          <span
            className="inline-flex shrink-0 items-center rounded-full bg-surface-container-high px-1.5 py-0.5 text-[9px] font-bold uppercase text-on-surface-variant"
            title="Não aparece na página pública nem em links enviados ao paciente"
          >
            Só interno
          </span>
        ) : null}
        {service.is_campaign_only ? (
          <span
            className="inline-flex shrink-0 items-center rounded-full bg-violet-500/12 px-1.5 py-0.5 text-[9px] font-bold uppercase text-violet-800 dark:text-violet-300"
            title="Serviço exclusivo para links de campanha"
          >
            Campanha
          </span>
        ) : null}
        {hasProfessional ? (
          <span
            className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-primary/12 px-1.5 py-0.5 text-[9px] font-bold text-primary"
            title="Profissionais que realizam este serviço"
          >
            <UserCircle2 className="h-2.5 w-2.5 shrink-0" aria-hidden />
            {professionalTagLabel(profCount)}
          </span>
        ) : !service.is_campaign_only ? (
          <span
            className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-500/12 px-1.5 py-0.5 text-[9px] font-bold text-amber-800 dark:text-amber-300"
            title="Nenhum profissional vinculado a este serviço"
          >
            Sem profissional
          </span>
        ) : null}
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-1 text-[11px] text-on-surface-variant">
          <Clock className="h-3 w-3 shrink-0 opacity-60" aria-hidden />
          {durationLabel(service.duration_min)}
        </span>
        {service.price_cents !== null ? (
          <span className="inline-flex items-center text-[11px] font-semibold text-primary dark:text-primary">
            {formatPrice(service.price_cents)}
          </span>
        ) : null}
      </div>
    </>
  )
}

function ServiceThumbnail({ service }: { service: Service }) {
  return (
    <span
      className={`flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl text-on-primary transition-opacity ${
        service.is_active ? '' : 'opacity-60'
      } ${service.image_url ? '' : 'bg-primary'}`}
    >
      {service.image_url ? (
        <Image
          src={service.image_url}
          alt={service.name}
          width={40}
          height={40}
          className="h-full w-full object-cover"
          unoptimized
        />
      ) : (
        <BriefcaseBusiness className="h-4 w-4" />
      )}
    </span>
  )
}

/* ── ServiceCard ─────────────────────────────────────────────────── */

function ServiceCard({
  service,
  locations,
  pending,
  onEdit,
  onRequestDeactivate,
  onRequestDelete,
  onActivate,
}: {
  service: Service
  locations: Location[]
  pending: boolean
  onEdit: (s: Service) => void
  onRequestDeactivate: (s: Service) => void
  onRequestDelete: (s: Service) => void
  onActivate: (id: string) => void
}) {
  return (
    <li
      className={`group relative flex flex-col overflow-hidden rounded-2xl border bg-surface-container-lowest transition-shadow hover:shadow-lg dark:bg-surface-container-low/30 ${
        service.is_active
          ? 'border-outline-variant/30 shadow-[0_2px_12px_rgba(0,80,97,0.07)]'
          : 'border-outline-variant/20 opacity-80 shadow-sm'
      }`}
    >
      <div
        className={`h-0.5 w-full shrink-0 ${service.is_active ? 'bg-green-500/60' : 'bg-outline-variant/30'}`}
        aria-hidden
      />

      <div className="flex flex-1 flex-col p-5">
        <div className="flex min-w-0 items-start gap-3">
          <ServiceThumbnail service={service} />
          <div className="min-w-0 flex-1 pt-0.5">
            <ServiceMeta service={service} locations={locations} />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <ServiceItemActions
            service={service}
            pending={pending}
            onEdit={onEdit}
            onRequestDeactivate={onRequestDeactivate}
            onRequestDelete={onRequestDelete}
            onActivate={onActivate}
          />
        </div>
      </div>
    </li>
  )
}

function ServiceListRow({
  service,
  locations,
  pending,
  onEdit,
  onRequestDeactivate,
  onRequestDelete,
  onActivate,
}: ServiceItemHandlers & { service: Service; locations: Location[] }) {
  return (
    <li
      className={`rounded-xl border bg-surface-container-lowest transition-colors hover:border-primary/25 hover:bg-primary/[0.02] dark:bg-surface-container-low/30 ${
        service.is_active ? 'border-outline-variant/35' : 'border-outline-variant/20 opacity-80'
      }`}
    >
      <div className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:gap-4 sm:p-4">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <ServiceThumbnail service={service} />
          <div className="min-w-0 flex-1">
            <ServiceMeta service={service} locations={locations} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-outline-variant/20 pt-3 sm:shrink-0 sm:border-t-0 sm:pt-0">
          <ServiceItemActions
            service={service}
            pending={pending}
            onEdit={onEdit}
            onRequestDeactivate={onRequestDeactivate}
            onRequestDelete={onRequestDelete}
            onActivate={onActivate}
            compact
          />
        </div>
      </div>
    </li>
  )
}

function StatsGrid({
  activeCount,
  inactiveCount,
  total,
}: {
  activeCount: number
  inactiveCount: number
  total: number
}) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
      <div className="rounded-xl border border-green-600/20 bg-green-500/8 dark:bg-green-500/10 p-4">
        <p className="text-[10px] font-extrabold uppercase tracking-widest text-on-surface-variant/70">Ativos</p>
        <p className="mt-1.5 text-2xl font-bold tabular-nums leading-none text-green-700 dark:text-green-300">{activeCount}</p>
        <p className="mt-1 text-[11px] text-on-surface-variant/80 leading-snug">
          {activeCount === 1 ? 'Visível na agenda' : 'Visíveis na agenda'}
        </p>
      </div>
      <div className="rounded-xl border border-outline-variant/30 bg-surface-container-lowest/80 dark:bg-surface-container-low/30 p-4">
        <p className="text-[10px] font-extrabold uppercase tracking-widest text-on-surface-variant/70">Inativos</p>
        <p className="mt-1.5 text-2xl font-bold tabular-nums leading-none text-on-surface">{inactiveCount}</p>
        <p className="mt-1 text-[11px] text-on-surface-variant/80 leading-snug">
          {inactiveCount === 0 ? 'Todos ativos' : 'Ocultos da agenda'}
        </p>
      </div>
      <div className="col-span-2 lg:col-span-1 rounded-xl border border-outline-variant/30 bg-surface-container-lowest/80 dark:bg-surface-container-low/30 p-4">
        <p className="text-[10px] font-extrabold uppercase tracking-widest text-on-surface-variant/70">Total</p>
        <p className="mt-1.5 text-2xl font-bold tabular-nums leading-none text-on-surface">{total}</p>
        <p className="mt-1 text-[11px] text-on-surface-variant/80 leading-snug">
          {total === 1 ? 'Serviço cadastrado' : 'Serviços cadastrados'}
        </p>
      </div>
    </div>
  )
}

/* ── Main component ───────────────────────────────────────────────── */

interface Props {
  services: Service[]
  locations: Location[]
  activeCount: number
  pending: boolean
  pageTitle?: string
  pageDescription?: string
  onAdd: () => void
  onEdit: (s: Service) => void
  onRequestDeactivate: (s: Service) => void
  onRequestDelete: (s: Service) => void
  onActivate: (id: string) => void
}

export function ServicesDashboardPanel({
  services,
  locations,
  activeCount,
  pending,
  pageTitle = 'Serviços',
  pageDescription,
  onAdd,
  onEdit,
  onRequestDeactivate,
  onRequestDelete,
  onActivate,
}: Props) {
  const total = services.length
  const inactiveCount = total - activeCount
  const ordered = sortServices(services)
  const { mode: viewMode, setMode: setViewMode, hydrated } = usePersistedViewMode(
    SERVICES_VIEW_STORAGE_KEY,
    'cards',
  )

  const itemHandlers: ServiceItemHandlers = {
    pending,
    onEdit,
    onRequestDeactivate,
    onRequestDelete,
    onActivate,
  }

  if (total === 0) {
    return (
      <div id="painel-servicos" className="scroll-mt-20 space-y-5">
        <BListPageHero
          title={pageTitle}
          description={pageDescription}
          icon={BriefcaseBusiness}
          kicker="Catálogo da clínica"
        />
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-outline-variant/40 bg-surface-container/20 dark:bg-surface-container/10 px-4 py-14 sm:px-8 sm:py-20 text-center">
          <span
            className="flex h-16 w-16 items-center justify-center rounded-2xl mb-5"
            style={{ background: 'linear-gradient(135deg, rgba(0,80,97,0.12), rgba(24,105,125,0.06))' }}
            aria-hidden
          >
            <BriefcaseBusiness className="w-8 h-8 text-primary" />
          </span>
          <h2 className="text-lg font-bold text-on-surface mb-2">Nenhum serviço cadastrado</h2>
          <p className="text-sm text-on-surface-variant max-w-sm leading-relaxed mb-6">
            Cadastre os serviços da clínica. A duração de cada serviço define os blocos disponíveis na agenda dos profissionais.
          </p>
          <button
            type="button"
            onClick={onAdd}
            disabled={pending}
            className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-on-primary shadow-md hover:opacity-90 disabled:opacity-50 cursor-pointer"
            style={{ background: 'linear-gradient(135deg, #005061, #18697d)' }}
          >
            <Plus className="w-4 h-4" aria-hidden />
            Cadastrar primeiro serviço
          </button>
        </div>
      </div>
    )
  }

  return (
    <BListPageLayout
      id="painel-servicos"
      title={pageTitle}
      description={pageDescription}
      ctaLabel="Novo serviço"
      onAdd={onAdd}
      pending={pending}
      listTitle="Serviços cadastrados"
      listCount={total}
      heroIcon={BriefcaseBusiness}
      heroKicker="Catálogo da clínica"
      stats={<StatsGrid activeCount={activeCount} inactiveCount={inactiveCount} total={total} />}
      listToolbar={
        <ListViewModeToggle
          mode={viewMode}
          onChange={setViewMode}
          hydrated={hydrated}
        />
      }
    >
      {viewMode === 'list' ? (
        <ul className="flex flex-col gap-2" aria-label="Serviços cadastrados em lista">
          {ordered.map((s) => (
            <ServiceListRow key={s.id} service={s} locations={locations} {...itemHandlers} />
          ))}
        </ul>
      ) : (
        <ul
          className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
          aria-label="Serviços cadastrados em cards"
        >
          {ordered.map((s) => (
            <ServiceCard key={s.id} service={s} locations={locations} {...itemHandlers} />
          ))}
        </ul>
      )}
    </BListPageLayout>
  )
}
