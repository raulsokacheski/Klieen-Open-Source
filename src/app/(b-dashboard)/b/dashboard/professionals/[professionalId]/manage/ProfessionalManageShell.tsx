'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useSearchParams } from 'next/navigation'
import { type ProfessionalSummary } from '@/lib/actions/professionals'
import { ProfessionalFilterProvider } from '@/app/(dashboard)/ProfessionalFilterContext'
import { MyScheduleClient } from '@/app/(dashboard)/p/dashboard/my-schedule/MyScheduleClient'
import { MyServicesClient } from '@/app/(dashboard)/p/dashboard/my-services/MyServicesClient'
import type { ServiceItem } from '@/app/(dashboard)/p/dashboard/my-services/MyServicesClient'
import type { ProfessionalServiceLink } from '@/lib/actions/professionals'
import { ProntuarioSchemaSelect } from '@/app/(dashboard)/p/dashboard/config/geral/ProntuarioSchemaSelect'
import type { Location } from '@/lib/actions/locations'
import type { ProfScheduleDay } from '@/lib/actions/professionals'
import type { ProntuarioSchema } from '@/lib/actions/prontuario'
import type { ScheduleOverrideDayGroup } from '@/lib/actions/schedule-overrides'
import { ProfessionalTemporaryScheduleClient } from './ProfessionalTemporaryScheduleClient'
import {
  ArrowLeft,
  CalendarClock,
  BriefcaseBusiness,
  ClipboardList,
  Sparkles,
  CalendarRange,
  Settings2,
} from 'lucide-react'
import {
  CampaignLinkGenerator,
} from '@/app/(b-dashboard)/b/dashboard/profile/CampaignLinkGenerator'
import type { CampaignLinkMatrix } from '@/lib/booking/campaign-link-matrix'
import {
  countFutureWorkOverrideGroups,
  professionalIsBookableOnline,
  resolveProfessionalScheduleStateFromLocalData,
  type ProfessionalScheduleState,
} from '@/lib/scheduling/professional-schedule-readiness'

const MANAGE_TABS = [
  {
    id: 'schedule',
    label: 'Horários',
    shortLabel: 'Horários',
    icon: CalendarClock,
    description: 'Disponibilidade por unidade',
  },
  {
    id: 'services',
    label: 'Serviços',
    shortLabel: 'Serviços',
    icon: BriefcaseBusiness,
    description: 'Procedimentos do profissional',
  },
  {
    id: 'prontuario',
    label: 'Prontuário',
    shortLabel: 'Prontuário',
    icon: ClipboardList,
    description: 'Fichas clínicas',
  },
  {
    id: 'temporary',
    label: 'Temporários',
    shortLabel: 'Temporários',
    icon: CalendarRange,
    description: 'Atendimentos por data',
  },
  {
    id: 'settings',
    label: 'Configurações',
    shortLabel: 'Config.',
    icon: Settings2,
    description: 'Link de campanha',
  },
] as const

type ManageTabId = (typeof MANAGE_TABS)[number]['id']

function parseManageTab(raw: string | null, allowed: ManageTabId[]): ManageTabId {
  if (raw && allowed.includes(raw as ManageTabId)) {
    return raw as ManageTabId
  }
  return allowed[0] ?? 'schedule'
}

function visibleManageTabs(
  canManageProntuario: boolean,
  canManageCampaign: boolean,
): ManageTabId[] {
  return MANAGE_TABS.filter((tab) => {
    if (tab.id === 'prontuario') return canManageProntuario
    if (tab.id === 'settings') return canManageCampaign
    return true
  }).map((tab) => tab.id)
}

export type ManageProfessionalHead = {
  id: string
  name: string
  avatar_url: string | null
  linked_user_id: string | null
}

type Props = {
  professional: ManageProfessionalHead
  professionalSummary: ProfessionalSummary
  locations: Location[]
  initialLocationId: string | null
  initialSchedule: ProfScheduleDay[]
  allServices: ServiceItem[]
  initialServiceLinks: ProfessionalServiceLink[]
  activeSchemas: ProntuarioSchema[]
  initialProntuarioSchemaIds: string[]
  initialOverrideGroups: ScheduleOverrideDayGroup[]
  businessSlug: string
  scheduleOrigin: string
  campaignMatrix: CampaignLinkMatrix | null
  backHref: string
  isSecretariado: boolean
  canManageProntuario: boolean
  canManageCampaign: boolean
}

function countWorkingDays(days: ProfScheduleDay[]): number {
  return days.filter((d) => d.is_working && d.segments.length > 0).length
}

function ManageTabPanel({
  title,
  subtitle,
  icon: Icon,
  children,
}: {
  title: string
  subtitle: string
  icon: React.ComponentType<{ className?: string }>
  children: React.ReactNode
}) {
  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest">
      <div className="border-b border-outline-variant/25 bg-surface-container-low/40 px-3 py-3 sm:px-6 sm:py-5">
        <div className="flex min-w-0 items-start gap-2.5 sm:gap-3">
          <span className="flex h-8 w-8 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-lg sm:rounded-xl bg-primary/12 text-primary">
            <Icon className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold tracking-tight text-on-surface sm:text-lg">{title}</h2>
            <p className="mt-0.5 text-xs sm:text-sm text-on-surface-variant leading-snug line-clamp-2 sm:line-clamp-none">{subtitle}</p>
          </div>
        </div>
      </div>
      <div className="min-w-0 p-3 sm:p-5 md:p-6">{children}</div>
    </div>
  )
}

export function ProfessionalManageShell({
  professional,
  professionalSummary,
  locations,
  initialLocationId,
  initialSchedule,
  allServices,
  initialServiceLinks,
  activeSchemas,
  initialProntuarioSchemaIds,
  initialOverrideGroups,
  businessSlug,
  scheduleOrigin,
  campaignMatrix,
  backHref,
  isSecretariado,
  canManageProntuario,
  canManageCampaign,
}: Props) {
  const allowedTabs = useMemo(
    () => visibleManageTabs(canManageProntuario, canManageCampaign),
    [canManageProntuario, canManageCampaign],
  )
  const visibleTabDefs = useMemo(
    () => MANAGE_TABS.filter((tab) => allowedTabs.includes(tab.id)),
    [allowedTabs],
  )
  const searchParams = useSearchParams()
  const tabFromUrl = useMemo(
    () => parseManageTab(searchParams.get('tab'), allowedTabs),
    [searchParams, allowedTabs],
  )
  const [activeTab, setActiveTab] = useState<ManageTabId>(tabFromUrl)

  useEffect(() => {
    setActiveTab(tabFromUrl)
  }, [tabFromUrl])

  const stats = useMemo(() => {
    const workingDays = countWorkingDays(initialSchedule)
    const futureOverrideDays = countFutureWorkOverrideGroups(initialOverrideGroups)
    const scheduleState: ProfessionalScheduleState = resolveProfessionalScheduleStateFromLocalData({
      recurringWorkingDays: workingDays,
      overrideGroups: initialOverrideGroups,
    })
    const servicesOn = new Set(initialServiceLinks.map(l => l.serviceId)).size
    const activeServiceTotal = allServices.filter((s) => s.is_active).length
    const prontuarioLabel =
      initialProntuarioSchemaIds.length === 0
        ? activeSchemas.length > 0
          ? 'Todos ativos'
          : '—'
        : `${initialProntuarioSchemaIds.length} ficha${initialProntuarioSchemaIds.length !== 1 ? 's' : ''}`

    const scheduleOk = scheduleState !== 'none'
    const bookableOnline = professionalIsBookableOnline(scheduleState)
    const servicesOk = servicesOn > 0
    const prontWarnNoSchemas = activeSchemas.length === 0
    const prontOk = !prontWarnNoSchemas
    const bookingBaseReady = (scheduleOk ? 1 : 0) + (servicesOk ? 1 : 0)

    return {
      workingDays,
      futureOverrideDays,
      scheduleState,
      servicesOn,
      activeServiceTotal,
      prontuarioLabel,
      scheduleOk,
      bookableOnline,
      servicesOk,
      prontOk,
      prontWarnNoSchemas,
      bookingBaseReady,
    }
  }, [
    initialSchedule,
    initialServiceLinks,
    initialOverrideGroups,
    allServices,
    activeSchemas.length,
    initialProntuarioSchemaIds.length,
  ])

  const initials = professional.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()

  const tabMeta: Record<ManageTabId, { ok: boolean; warn?: boolean; stat: string; hint: string }> = {
    schedule: {
      ok: stats.scheduleOk,
      stat:
        stats.scheduleState === 'temporary_only'
          ? `${stats.futureOverrideDays} data(s)`
          : `${stats.workingDays} dia(s)`,
      hint:
        stats.scheduleState === 'temporary_only'
          ? 'só temporários'
          : 'com atendimento',
    },
    services: {
      ok: stats.servicesOk,
      stat: `${stats.servicesOn}`,
      hint: `de ${stats.activeServiceTotal} ativos`,
    },
    prontuario: {
      ok: stats.prontOk,
      warn: stats.prontWarnNoSchemas,
      stat: stats.prontWarnNoSchemas ? 'Cadastre' : stats.prontuarioLabel,
      hint: stats.prontWarnNoSchemas ? 'fichas no negócio' : 'fichas aplicadas',
    },
    temporary: {
      ok: initialOverrideGroups.length > 0,
      stat: `${initialOverrideGroups.length}`,
      hint: 'datas futuras',
    },
    settings: {
      ok: stats.bookableOnline && stats.servicesOk,
      stat: stats.bookableOnline && stats.servicesOk ? 'Pronto' : 'Incompleto',
      hint: 'link de campanha',
    },
  }

  const scheduleBanner = useMemo(() => {
    if (stats.scheduleState === 'none') {
      return {
        tone: 'warn' as const,
        title: 'Nenhum horário configurado',
        body: 'Cadastre agenda semanal na aba Horários ou atendimentos temporários na aba Temporários para liberar o agendamento online.',
      }
    }
    if (stats.scheduleState === 'temporary_only') {
      return {
        tone: 'info' as const,
        title: 'Sem agenda semanal fixa',
        body: 'O agendamento online usa apenas as datas temporárias cadastradas. Quando expirarem, cadastre novas datas ou configure horários semanais.',
      }
    }
    return null
  }, [stats.scheduleState])

  const activeTabDef = visibleTabDefs.find((tab) => tab.id === activeTab) ?? visibleTabDefs[0]
  const activeTabMeta = activeTabDef ? tabMeta[activeTabDef.id] : null

  return (
    <div className="mx-auto w-full min-w-0 max-w-5xl space-y-4 pb-16 sm:space-y-8 sm:pb-12">
      <div className="relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/[0.08] via-surface-container-lowest to-secondary/[0.04]">
        <div className="relative px-4 py-4 sm:px-8 sm:py-8 md:px-10 md:py-10">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-on-surface-variant hover:text-primary mb-3 sm:mb-6 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            {isSecretariado ? 'Voltar à gestão' : 'Voltar à gestão do profissional'}
          </Link>

          <div className="flex flex-col gap-4 sm:gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex min-w-0 flex-1 items-start gap-3 sm:gap-5">
              <div className="relative h-12 w-12 sm:h-16 sm:w-16 shrink-0 overflow-hidden rounded-xl bg-gradient-to-br from-primary/25 to-primary/5 ring-1 ring-primary/20">
                {professional.avatar_url ? (
                  <Image
                    src={professional.avatar_url}
                    alt=""
                    width={64}
                    height={64}
                    className="h-full w-full object-cover"
                    unoptimized
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-sm sm:text-lg font-bold text-primary">
                    {initials}
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-primary/15 px-2.5 py-0.5 text-[10px] sm:px-3 sm:py-1 sm:text-[11px] font-bold uppercase tracking-wide text-primary">
                  <Sparkles className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                  {isSecretariado ? 'Gestão assistida' : 'Gestão operacional'}
                </div>
                <h1 className="mt-1.5 sm:mt-3 text-xl font-extrabold tracking-tight text-on-surface sm:text-3xl">
                  {isSecretariado ? 'Agenda e serviços' : 'Gestão do profissional'}
                </h1>
                <p className="mt-0.5 sm:mt-2 text-sm font-semibold text-on-surface sm:text-lg truncate">{professional.name}</p>
                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-on-surface-variant hidden sm:block">
                  {isSecretariado
                    ? 'Horários, serviços e atendimentos temporários do profissional que você acompanha.'
                    : 'Configure horários, serviços e prontuário em abas separadas — ideal quando há muitas unidades ou procedimentos.'}
                </p>
              </div>
            </div>

            {/* Mobile: barra compacta de progresso */}
            <div className="flex items-center gap-3 rounded-xl border border-outline-variant/40 bg-surface-container-lowest/90 px-3 py-2.5 sm:hidden">
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-extrabold uppercase tracking-widest text-outline">Agendamento online</p>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-container-high">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-primary to-secondary transition-all duration-500"
                    style={{ width: `${(stats.bookingBaseReady / 2) * 100}%` }}
                  />
                </div>
              </div>
              <span className="shrink-0 text-lg font-black tabular-nums text-primary">
                {stats.bookingBaseReady}<span className="text-sm font-bold text-on-surface-variant">/2</span>
              </span>
            </div>

            {/* Desktop/tablet: card completo */}
            <div className="hidden sm:flex w-full shrink-0 flex-col gap-3 rounded-xl border border-outline-variant/40 bg-surface-container-lowest/90 px-4 py-4 sm:px-5 lg:max-w-[240px] lg:self-start">
              <p className="text-[10px] font-extrabold uppercase tracking-widest text-outline">Agendamento online</p>
              <div className="flex items-end gap-2">
                <span className="text-4xl font-black tabular-nums text-primary">{stats.bookingBaseReady}</span>
                <span className="pb-1 text-sm font-bold text-on-surface-variant">/ 2 requisitos</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-surface-container-high">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-primary to-secondary transition-all duration-500"
                  style={{ width: `${(stats.bookingBaseReady / 2) * 100}%` }}
                />
              </div>
              <p className="text-xs leading-snug text-on-surface-variant">
                Horários (semanal ou temporário) + serviços liberam a agenda pública.
              </p>
            </div>
          </div>
        </div>
      </div>

      {scheduleBanner ? (
        <div
          className={`rounded-2xl border px-3 py-2.5 text-sm leading-relaxed sm:px-5 sm:py-3 ${
            scheduleBanner.tone === 'warn'
              ? 'border-amber-500/30 bg-amber-500/10 text-amber-950 dark:text-amber-100'
              : 'border-primary/25 bg-primary/8 text-on-surface'
          }`}
          role="status"
        >
          <p className="font-semibold text-sm">{scheduleBanner.title}</p>
          <p className="mt-0.5 text-xs opacity-90 sm:mt-1 sm:text-sm line-clamp-2 sm:line-clamp-none">{scheduleBanner.body}</p>
        </div>
      ) : null}

      <nav
        aria-label="Seções da gestão do profissional"
        className="sticky top-2 z-20 rounded-2xl border border-outline-variant/30 bg-surface-container-lowest/95 shadow-sm backdrop-blur-md"
      >
        {/* Mobile: chips em wrap — evita corte (main tem overflow-x-hidden + touch-pan-y) */}
        <div className="sm:hidden">
          <div className="flex flex-wrap gap-1.5 p-2">
            {visibleTabDefs.map((tab) => {
              const Icon = tab.icon
              const meta = tabMeta[tab.id]
              const isActive = activeTab === tab.id
              const statusDot = meta.warn
                ? 'bg-amber-500'
                : meta.ok
                  ? 'bg-primary'
                  : 'bg-error'
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={[
                    'inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11px] font-bold transition-colors',
                    isActive
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest',
                  ].join(' ')}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  <span className="truncate">{tab.shortLabel}</span>
                  {!isActive ? (
                    <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusDot}`} aria-hidden />
                  ) : null}
                </button>
              )
            })}
          </div>
          {activeTabDef && activeTabMeta ? (
            <div className="flex items-baseline justify-between gap-2 border-t border-outline-variant/25 px-3 py-2">
              <p className="min-w-0 truncate text-xs text-on-surface-variant">
                <span className="font-semibold text-on-surface">{activeTabDef.label}</span>
                <span className="mx-1.5 text-outline">·</span>
                {activeTabDef.description}
              </p>
              <p className="shrink-0 text-xs font-extrabold tabular-nums text-on-surface">
                {activeTabMeta.stat}
                <span className="ml-1 font-medium text-on-surface-variant">{activeTabMeta.hint}</span>
              </p>
            </div>
          ) : null}
        </div>

        {/* Desktop/tablet: cards com estatísticas */}
        <div
          className={`hidden sm:grid gap-2 p-2 ${
            visibleTabDefs.length >= 5
              ? 'sm:grid-cols-3 lg:grid-cols-5'
              : visibleTabDefs.length === 4
                ? 'sm:grid-cols-2 lg:grid-cols-4'
                : 'sm:grid-cols-3'
          }`}
        >
          {visibleTabDefs.map((tab) => {
            const Icon = tab.icon
            const meta = tabMeta[tab.id]
            const isActive = activeTab === tab.id
            const toneOk = meta.warn
              ? 'border-amber-500/35 bg-amber-500/[0.07]'
              : meta.ok
                ? 'border-primary/25 bg-primary/[0.06]'
                : 'border-error/30 bg-error/[0.06]'
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={[
                  'flex min-h-[72px] cursor-pointer flex-col items-start gap-1 rounded-xl border px-3 py-2.5 text-left transition-all',
                  isActive
                    ? 'border-primary bg-primary/10 ring-2 ring-primary/20'
                    : `${toneOk} hover:border-primary/35 hover:bg-surface-container-high`,
                ].join(' ')}
              >
                <span className="flex w-full items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-outline">
                  <Icon className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                  {tab.shortLabel}
                </span>
                <span className="w-full truncate text-sm font-extrabold text-on-surface">{meta.stat}</span>
                <span className="text-[11px] leading-snug text-on-surface-variant">{meta.hint}</span>
              </button>
            )
          })}
        </div>
      </nav>

      {activeTab === 'schedule' ? (
        <ManageTabPanel
          title="Horários por unidade"
          subtitle={`${locations.length} unidade${locations.length !== 1 ? 's' : ''} no negócio — escolha uma clínica e configure a semana.`}
          icon={CalendarClock}
        >
          <ProfessionalFilterProvider professionals={[professionalSummary]} lockedProfId={professional.id}>
            <MyScheduleClient
              variant="manage"
              locations={locations}
              initialLocationId={initialLocationId}
              initialSchedule={initialSchedule}
            />
          </ProfessionalFilterProvider>
        </ManageTabPanel>
      ) : null}

      {activeTab === 'services' ? (
        <ManageTabPanel
          title="Serviços do profissional"
          subtitle={`${stats.activeServiceTotal} serviço${stats.activeServiceTotal !== 1 ? 's' : ''} ativo${stats.activeServiceTotal !== 1 ? 's' : ''} — use busca e filtros para encontrar rapidamente.`}
          icon={BriefcaseBusiness}
        >
          <ProfessionalFilterProvider professionals={[professionalSummary]} lockedProfId={professional.id}>
            <MyServicesClient
              variant="manage"
              allServices={allServices}
              initialServiceLinks={initialServiceLinks}
              locations={locations}
              initialLocationId={initialLocationId}
            />
          </ProfessionalFilterProvider>
        </ManageTabPanel>
      ) : null}

      {activeTab === 'prontuario' && canManageProntuario ? (
        <ManageTabPanel
          title="Fichas de prontuário"
          subtitle={`${activeSchemas.length} ficha${activeSchemas.length !== 1 ? 's' : ''} ativa${activeSchemas.length !== 1 ? 's' : ''} — vazio significa todas disponíveis · salvamento automático`}
          icon={ClipboardList}
        >
          <ProntuarioSchemaSelect
            variant="manage"
            professionalId={professional.id}
            professionalName={professional.name}
            schemas={activeSchemas}
            initialSelectedIds={initialProntuarioSchemaIds}
          />
        </ManageTabPanel>
      ) : null}

      {activeTab === 'temporary' ? (
        <ManageTabPanel
          title="Atendimentos temporários"
          subtitle="Datas específicas com unidade e horário — prevalecem sobre a agenda recorrente no agendamento online."
          icon={CalendarRange}
        >
          <ProfessionalTemporaryScheduleClient
            professionalId={professional.id}
            locations={locations}
            initialGroups={initialOverrideGroups}
            allServices={allServices}
            serviceLinks={initialServiceLinks}
            onOpenServicesTab={() => setActiveTab('services')}
          />
        </ManageTabPanel>
      ) : null}

      {activeTab === 'settings' && canManageCampaign && campaignMatrix ? (
        <ManageTabPanel
          title="Configurações"
          subtitle="Link de agendamento para campanhas e divulgação deste profissional."
          icon={Settings2}
        >
          <div className="space-y-4">
            {!stats.servicesOk ? (
              <p className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-sm leading-relaxed text-amber-950 dark:text-amber-100">
                Para o link funcionar no agendamento online, vincule serviços deste profissional na aba
                Serviços.
              </p>
            ) : !stats.bookableOnline ? (
              <p className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-sm leading-relaxed text-amber-950 dark:text-amber-100">
                Este profissional ainda não aparece no agendamento online. Configure horários semanais ou
                atendimentos temporários futuros.
              </p>
            ) : null}
            <CampaignLinkGenerator
              slug={businessSlug}
              scheduleOrigin={scheduleOrigin}
              matrix={campaignMatrix}
              fixedProfessionalId={professional.id}
              fixedProfessionalName={professional.name}
            />
          </div>
        </ManageTabPanel>
      ) : null}
    </div>
  )
}
