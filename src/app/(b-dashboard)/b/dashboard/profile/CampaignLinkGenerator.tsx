'use client'

import { useEffect, useMemo, useState } from 'react'
import { Check, Copy, Link2 } from 'lucide-react'
import { SelectableDatesCalendarField } from '@/components/booking/SelectableDatesCalendarField'
import { buildPublicScheduleUrl } from '@/lib/booking/public-schedule-url'
import { formatServicePriceCents } from '@/lib/booking/service-price-display'
import {
  filterCampaignLocations,
  filterCampaignOnlyServices,
  filterCampaignProfessionals,
  filterCampaignSelectableDates,
  filterCampaignServices,
  formatCampaignLocationSelectLabel,
  formatCampaignServiceSelectLabel,
  isCampaignSelectionBookable,
  type CampaignLinkMatrix,
  type CampaignLinkOption,
} from '@/lib/booking/campaign-link-matrix'

export type { CampaignLinkOption }

type Props = {
  slug: string
  scheduleOrigin: string
  /** Matriz validada — unidade, serviço e profissional respeitam agenda e vínculos */
  matrix: CampaignLinkMatrix
  /** Fixa o profissional na URL (painel do profissional / gestão) */
  fixedProfessionalId?: string
  fixedProfessionalName?: string
  /** Texto introdutório opcional */
  intro?: string
  /** Sem borda/card externo — uso dentro de outro painel */
  embedded?: boolean
}

const selectClass =
  'w-full rounded-xl border border-outline-variant/50 bg-surface-container-high px-3 py-2.5 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40'

export function CampaignLinkGenerator({
  slug,
  scheduleOrigin,
  matrix,
  fixedProfessionalId,
  fixedProfessionalName,
  intro,
  embedded = false,
}: Props) {
  const [locationId, setLocationId] = useState('')
  const [serviceId, setServiceId] = useState('')
  const [campaignServiceId, setCampaignServiceId] = useState('')
  const [professionalId, setProfessionalId] = useState('')
  const [preferredDate, setPreferredDate] = useState('')
  const [lockPreferredDate, setLockPreferredDate] = useState(false)
  const [showServicePrice, setShowServicePrice] = useState(true)
  const [copied, setCopied] = useState(false)

  const effectiveServiceId = campaignServiceId || serviceId || null
  const effectiveProfessionalId = fixedProfessionalId ?? (professionalId || null)

  const availableLocations = useMemo(
    () => filterCampaignLocations(matrix, effectiveProfessionalId),
    [matrix, effectiveProfessionalId],
  )

  const availableServices = useMemo(
    () => filterCampaignServices(matrix, effectiveProfessionalId, locationId || null),
    [matrix, effectiveProfessionalId, locationId],
  )

  const availableCampaignServices = useMemo(
    () => filterCampaignOnlyServices(matrix, effectiveProfessionalId, locationId || null),
    [matrix, effectiveProfessionalId, locationId],
  )

  const availableProfessionals = useMemo(
    () =>
      fixedProfessionalId
        ? []
        : filterCampaignProfessionals(matrix, locationId || null, effectiveServiceId),
    [matrix, fixedProfessionalId, locationId, effectiveServiceId],
  )

  const availableDates = useMemo(
    () =>
      filterCampaignSelectableDates(
        matrix,
        effectiveProfessionalId,
        locationId || null,
      ),
    [matrix, effectiveProfessionalId, locationId],
  )

  const datePickerDisabled = !effectiveProfessionalId || availableDates.length === 0

  useEffect(() => {
    if (locationId && !availableLocations.some((l) => l.id === locationId)) {
      setLocationId('')
    }
  }, [locationId, availableLocations])

  useEffect(() => {
    if (serviceId && !availableServices.some((s) => s.id === serviceId)) {
      setServiceId('')
    }
  }, [serviceId, availableServices])

  useEffect(() => {
    if (campaignServiceId && !availableCampaignServices.some((s) => s.id === campaignServiceId)) {
      setCampaignServiceId('')
    }
  }, [campaignServiceId, availableCampaignServices])

  useEffect(() => {
    if (professionalId && !availableProfessionals.some((p) => p.id === professionalId)) {
      setProfessionalId('')
    }
  }, [professionalId, availableProfessionals])

  useEffect(() => {
    if (preferredDate && !availableDates.includes(preferredDate)) {
      setPreferredDate('')
    }
  }, [preferredDate, availableDates])

  useEffect(() => {
    if (!preferredDate && lockPreferredDate) {
      setLockPreferredDate(false)
    }
  }, [preferredDate, lockPreferredDate])

  const selectedServiceOption = useMemo(() => {
    if (!effectiveServiceId) return null
    return (
      matrix.campaignServices.find((s) => s.id === effectiveServiceId) ??
      matrix.services.find((s) => s.id === effectiveServiceId) ??
      null
    )
  }, [matrix.campaignServices, matrix.services, effectiveServiceId])

  const selectedServiceHasPrice = selectedServiceOption?.price_cents != null
  const selectedServiceIsCampaign = selectedServiceOption
    ? matrix.campaignServices.some((s) => s.id === selectedServiceOption.id)
    : false

  const selectionBookable = isCampaignSelectionBookable(matrix, {
    professionalId: effectiveProfessionalId,
    locationId: locationId || null,
    serviceId: effectiveServiceId,
    preferredDate: preferredDate || null,
  })

  const canCopyLink = selectionBookable && !!effectiveProfessionalId

  const campaignUrl = useMemo(
    () =>
      buildPublicScheduleUrl(
        slug,
        {
          locationId: locationId || null,
          serviceId: effectiveServiceId,
          professionalId: effectiveProfessionalId,
          preferredDate: preferredDate || null,
          lockPreferredDate: preferredDate && lockPreferredDate ? true : null,
          showServicePrice: selectedServiceHasPrice && !showServicePrice ? false : null,
        },
        scheduleOrigin,
        matrix.slugRegistry,
      ),
    [slug, scheduleOrigin, locationId, effectiveServiceId, effectiveProfessionalId, preferredDate, lockPreferredDate, showServicePrice, selectedServiceHasPrice, matrix.slugRegistry],
  )

  /** Garante URL absoluta na UI (origin vazio no servidor → path relativo). */
  const absoluteCampaignUrl = useMemo(() => {
    if (/^https?:\/\//i.test(campaignUrl)) return campaignUrl
    const origin = scheduleOrigin.trim()
    if (!origin) return campaignUrl
    const path = campaignUrl.startsWith('/') ? campaignUrl : `/${campaignUrl}`
    return `${origin.replace(/\/$/, '')}${path}`
  }, [campaignUrl, scheduleOrigin])

  async function handleCopy() {
    if (!canCopyLink) return
    try {
      const toCopy =
        /^https?:\/\//i.test(absoluteCampaignUrl)
          ? absoluteCampaignUrl
          : `${window.location.origin.replace(/\/$/, '')}${
              absoluteCampaignUrl.startsWith('/') ? absoluteCampaignUrl : `/${absoluteCampaignUrl}`
            }`
      await navigator.clipboard.writeText(toCopy)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* clipboard indisponível */
    }
  }

  const fixedProfInMatrix =
    !fixedProfessionalId || matrix.professionals.some((p) => p.id === fixedProfessionalId)

  const hasAnyOption =
    availableLocations.length > 0 ||
    availableServices.length > 0 ||
    availableCampaignServices.length > 0 ||
    availableProfessionals.length > 0 ||
    !!fixedProfessionalId

  const defaultIntro = fixedProfessionalId
    ? `Gere um link de agendamento já com ${fixedProfessionalName ? fixedProfessionalName : 'este profissional'} selecionado. Só aparecem unidades e serviços compatíveis com a agenda. Serviços de campanha não precisam estar vinculados ao profissional.`
    : 'Selecione um profissional para gerar o link. Unidade, serviço e data são opcionais. Serviços de campanha não precisam estar vinculados ao profissional.'

  const content = (
    <>
      {!embedded ? (
        <>
          <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-outline">
            Link de campanha
          </p>
          <p className="mb-4 text-xs leading-relaxed text-on-surface-variant sm:text-sm">
            {intro ?? defaultIntro}
          </p>
        </>
      ) : (
        <p className="mb-4 text-xs leading-relaxed text-on-surface-variant sm:text-sm">
          {intro ?? defaultIntro}
        </p>
      )}

      {matrix.redirectOnlyLocations.length > 0 ? (
        <p className="mb-4 rounded-xl border border-outline-variant/40 bg-surface-container-low px-3 py-2.5 text-xs leading-relaxed text-on-surface-variant">
          {matrix.redirectOnlyLocations.length === 1
            ? `A unidade "${matrix.redirectOnlyLocations[0]!.name}" usa redirecionamento externo e não entra neste gerador.`
            : `${matrix.redirectOnlyLocations.length} unidades usam redirecionamento externo e não aparecem aqui.`}{' '}
          Use o link configurado na unidade para divulgação.
        </p>
      ) : null}

      {fixedProfessionalId && !fixedProfInMatrix ? (
        <p className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-sm leading-relaxed text-amber-950 dark:text-amber-100">
          Configure horários e serviços deste profissional antes de gerar links. O agendamento
          online exibe profissionais com agenda semanal, temporários futuros e serviços vinculados.
        </p>
      ) : !hasAnyOption ? (
        <p className="text-sm text-on-surface-variant">
          Nenhuma combinação válida no momento. Verifique horários, unidades e serviços vinculados
          aos profissionais.
        </p>
      ) : (
        <div className="space-y-3">
          {fixedProfessionalId ? (
            <div className="rounded-xl border border-primary/20 bg-primary/5 px-3 py-2.5 text-sm">
              <span className="text-xs font-semibold text-on-surface-variant">Profissional</span>
              <p className="mt-0.5 font-semibold text-on-surface">
                {fixedProfessionalName ?? 'Este profissional'}
              </p>
              <p className="mt-1 text-[11px] text-on-surface-variant">
                Sempre incluído neste link.
              </p>
            </div>
          ) : null}

          {!fixedProfessionalId && availableProfessionals.length > 0 ? (
            <div>
              <label
                htmlFor="campaign-professional"
                className="mb-1.5 block text-xs font-semibold text-on-surface-variant"
              >
                Profissional <span className="text-error">*</span>
              </label>
              <select
                id="campaign-professional"
                value={professionalId}
                onChange={(e) => setProfessionalId(e.target.value)}
                required
                className={selectClass}
              >
                <option value="" disabled>
                  Selecione um profissional
                </option>
                {availableProfessionals.map((prof) => (
                  <option key={prof.id} value={prof.id}>
                    {prof.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {availableLocations.length > 0 ? (
            <div>
              <label
                htmlFor="campaign-location"
                className="mb-1.5 block text-xs font-semibold text-on-surface-variant"
              >
                Unidade
              </label>
              <select
                id="campaign-location"
                value={locationId}
                onChange={(e) => setLocationId(e.target.value)}
                className={selectClass}
              >
                <option value="">Qualquer unidade</option>
                {availableLocations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {formatCampaignLocationSelectLabel(loc)}
                  </option>
                ))}
              </select>
            </div>
          ) : effectiveProfessionalId ? (
            <p className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-950 dark:text-amber-100">
              Este profissional não tem horários em nenhuma unidade ativa. Configure a agenda antes
              de fixar uma unidade no link.
            </p>
          ) : null}

          {(availableServices.length > 0 || availableCampaignServices.length > 0) ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {availableServices.length > 0 ? (
                <div>
                  <label
                    htmlFor="campaign-service"
                    className="mb-1.5 block text-xs font-semibold text-on-surface-variant"
                  >
                    Serviço
                  </label>
                  <select
                    id="campaign-service"
                    value={serviceId}
                    onChange={(e) => {
                      setServiceId(e.target.value)
                      if (e.target.value) setCampaignServiceId('')
                    }}
                    className={selectClass}
                  >
                    <option value="">Qualquer serviço</option>
                    {availableServices.map((svc) => (
                      <option key={svc.id} value={svc.id}>
                        {formatCampaignServiceSelectLabel(svc, matrix.locations, locationId || null)}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              {availableCampaignServices.length > 0 ? (
                <div>
                  <label
                    htmlFor="campaign-only-service"
                    className="mb-1.5 block text-xs font-semibold text-on-surface-variant"
                  >
                    Serviço de campanha
                  </label>
                  <select
                    id="campaign-only-service"
                    value={campaignServiceId}
                    onChange={(e) => {
                      setCampaignServiceId(e.target.value)
                      if (e.target.value) setServiceId('')
                    }}
                    className={selectClass}
                  >
                    <option value="">Nenhum</option>
                    {availableCampaignServices.map((svc) => (
                      <option key={svc.id} value={svc.id}>
                        {formatCampaignServiceSelectLabel(svc, matrix.locations, locationId || null)}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </div>
          ) : null}

          {selectedServiceHasPrice && selectedServiceOption ? (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-outline-variant/35 bg-surface-container-low px-3 py-2.5">
              <input
                type="checkbox"
                checked={showServicePrice}
                onChange={(e) => setShowServicePrice(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-outline-variant/60 text-primary focus:ring-primary/40"
              />
              <span className="min-w-0 text-xs leading-relaxed text-on-surface">
                <span className="font-semibold">Mostrar preço no link</span>
                <span className="mt-0.5 block text-on-surface-variant">
                  {selectedServiceIsCampaign && (selectedServiceOption.price_cents ?? 0) > 0
                    ? `Quem abrir vê “Por apenas ${formatServicePriceCents(selectedServiceOption.price_cents ?? 0)}” no topo e no resumo.`
                    : `Quem abrir vê o valor (${formatServicePriceCents(selectedServiceOption.price_cents ?? 0)}) no topo e no resumo.`}
                  {' '}Desmarque para este link não informar o preço.
                </span>
              </span>
            </label>
          ) : null}

          <div className="space-y-1.5">
            <p className="block text-xs font-semibold text-on-surface-variant">
              Data <span className="font-normal text-outline">(opcional)</span>
            </p>
            <SelectableDatesCalendarField
              id="campaign-date"
              describedBy="campaign-date-hint"
              availableDates={availableDates}
              value={preferredDate}
              onChange={setPreferredDate}
              disabled={datePickerDisabled}
            />
            {preferredDate ? (
              <label className="mt-2 flex cursor-pointer items-start gap-2.5 rounded-xl border border-outline-variant/35 bg-surface-container-low px-3 py-2.5">
                <input
                  type="checkbox"
                  checked={lockPreferredDate}
                  onChange={(e) => setLockPreferredDate(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-outline-variant/60 text-primary focus:ring-primary/40"
                />
                <span className="min-w-0 text-xs leading-relaxed text-on-surface">
                  <span className="font-semibold">Bloquear data no link</span>
                  <span className="mt-0.5 block text-on-surface-variant">
                    Quem abrir o link só poderá agendar neste dia — não poderá escolher outra
                    data.
                  </span>
                </span>
              </label>
            ) : null}
            {!effectiveProfessionalId ? (
              <p
                id="campaign-date-hint"
                className="max-w-md text-[11px] leading-relaxed text-on-surface-variant"
              >
                Selecione um profissional para escolher uma data específica no link.
              </p>
            ) : availableDates.length === 0 ? (
              <p
                id="campaign-date-hint"
                className="max-w-md text-[11px] leading-relaxed text-amber-950 dark:text-amber-100"
              >
                Não há datas disponíveis nos próximos meses para este profissional
                {locationId ? ' nesta unidade' : ''}. Ajuste a agenda antes de fixar uma data no
                link.
              </p>
            ) : (
              <p
                id="campaign-date-hint"
                className="max-w-md text-[11px] leading-relaxed text-on-surface-variant"
              >
                Só aparecem dias em que este profissional atende
                {locationId ? ' nesta unidade' : ''}. Clique no campo para abrir o calendário.
                {lockPreferredDate
                  ? ' A data ficará fixa no link — o paciente não poderá alterá-la.'
                  : ' Sem bloqueio, a data apenas vem pré-selecionada e pode ser trocada.'}
              </p>
            )}
          </div>

          {!canCopyLink && !fixedProfessionalId && availableProfessionals.length > 0 ? (
            <p className="rounded-xl border border-outline-variant/40 bg-surface-container-low px-3 py-2.5 text-xs text-on-surface-variant">
              Selecione um profissional para gerar e copiar o link de campanha.
            </p>
          ) : null}

          {!selectionBookable && effectiveProfessionalId && (locationId || effectiveServiceId || preferredDate) ? (
            <p className="rounded-xl border border-error/25 bg-error-container/20 px-3 py-2.5 text-xs text-error">
              A combinação selecionada não é válida para agendamento. Escolha outra unidade,
              serviço ou data compatível.
            </p>
          ) : null}

          {canCopyLink ? (
            <>
              <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-outline-variant/35 bg-surface-container px-3 py-3 sm:px-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Link2 className="h-4 w-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1 truncate font-mono text-xs text-on-surface sm:text-sm">
                  {absoluteCampaignUrl}
                </span>
              </div>

              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-outline-variant/50 bg-surface-container-low px-3 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-high sm:w-auto sm:px-4 dark:border-primary/35 dark:bg-primary dark:text-on-primary dark:hover:bg-primary dark:hover:opacity-90"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 shrink-0 text-primary dark:text-on-primary" aria-hidden />
                ) : (
                  <Copy className="h-3.5 w-3.5 shrink-0 text-outline dark:text-on-primary" aria-hidden />
                )}
                {copied ? 'Copiado!' : 'Copiar link'}
              </button>
            </>
          ) : null}
        </div>
      )}
    </>
  )

  if (embedded) {
    return <div aria-label="Links de campanha">{content}</div>
  }

  return (
    <section
      aria-label="Links de campanha"
      className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-4 shadow-sm sm:p-5"
    >
      {content}
    </section>
  )
}
