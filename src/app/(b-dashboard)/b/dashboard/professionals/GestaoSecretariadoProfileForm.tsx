'use client'

import { useEffect, useMemo, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { ArrowLeft, MapPin, ShieldCheck } from 'lucide-react'
import type { GestaoSecretariadoProfile } from '@/lib/secretariado/gestao-page'
import type { SecretariadoLocationOption } from './SecretariadoLocationPicker'
import { SecretariadoPermissionsPanel } from './SecretariadoPermissionsPanel'
import { SecretariadoLocationPicker } from './SecretariadoLocationPicker'
import { GestaoStepSection } from './GestaoStepSection'
import { setSecretariadoAgendaLocations } from '@/lib/actions/professional-agenda-locations'
import { GESTAO_HREF } from '@/lib/secretariado/gestao-routes'
import { toast } from '@/lib/toast'
import {
  configurableSecretariadoModuleKeys,
  resolveSecretariadoPermissions,
  type SecretariadoModuleOverrides,
  type SecretariadoTemplate,
} from '@/lib/secretariado/permissions'

const LOCATIONS_AUTOSAVE_SCOPE = 'gestao-secretariado-locations'

const TEMPLATE_LABEL: Record<SecretariadoTemplate, string> = {
  recepcao: 'Recepção',
  master: 'Master',
  admin: 'Admin',
}

type Props = {
  profile: GestaoSecretariadoProfile
  businessLocations: SecretariadoLocationOption[]
}

export function GestaoSecretariadoProfileForm({ profile, businessLocations }: Props) {
  const [current, setCurrent] = useState(profile)
  const [locationIds, setLocationIds] = useState(profile.agenda_location_ids)
  const [locationPending, startLocationTransition] = useTransition()
  const savedLocationIdsRef = useRef(profile.agenda_location_ids)

  useEffect(() => {
    setCurrent(profile)
    setLocationIds(profile.agenda_location_ids)
    savedLocationIdsRef.current = profile.agenda_location_ids
  }, [profile])

  useEffect(() => {
    return () => {
      toast.dismissAutosave(LOCATIONS_AUTOSAVE_SCOPE)
    }
  }, [])

  const effectivePermissions = useMemo(
    () =>
      resolveSecretariadoPermissions(
        current.secretariado_template,
        current.secretariado_module_overrides,
      ),
    [current.secretariado_module_overrides, current.secretariado_template],
  )

  const activeModuleCount = useMemo(
    () => configurableSecretariadoModuleKeys().filter((key) => effectivePermissions[key]).length,
    [effectivePermissions],
  )

  const initials = current.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()

  const unitsOk = locationIds.length > 0
  const unitCountLabel =
    locationIds.length === 0
      ? 'Nenhuma unidade'
      : locationIds.length === 1
        ? '1 unidade'
        : `${locationIds.length} unidades`

  function handlePermissionsSaved(template: SecretariadoTemplate, overrides: SecretariadoModuleOverrides) {
    setCurrent((prev) => ({
      ...prev,
      secretariado_template: template,
      secretariado_module_overrides: overrides,
    }))
  }

  function handleLocationChange(nextIds: string[]) {
    if (locationPending) return

    setLocationIds(nextIds)

    if (nextIds.length === 0) {
      toast.warning('Selecione ao menos uma unidade.')
      return
    }

    toast.autosaveLoading(LOCATIONS_AUTOSAVE_SCOPE)
    startLocationTransition(async () => {
      const res = await setSecretariadoAgendaLocations(current.id, nextIds)
      if ('error' in res) {
        setLocationIds([...savedLocationIdsRef.current])
        toast.autosaveError(res.error, LOCATIONS_AUTOSAVE_SCOPE)
        return
      }
      savedLocationIdsRef.current = [...nextIds]
      setCurrent((prev) => ({ ...prev, agenda_location_ids: [...nextIds] }))
      toast.autosaved('Unidades salvas automaticamente', LOCATIONS_AUTOSAVE_SCOPE)
    })
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 sm:space-y-8 pb-2">
      <Link
        href={GESTAO_HREF}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-on-surface-variant hover:text-primary cursor-pointer transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Voltar à gestão
      </Link>

      <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-4 sm:p-5">
        <div className="flex items-start gap-4">
          <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-gradient-to-br from-secondary/25 to-secondary/5 ring-1 ring-outline-variant/30">
            {current.avatar_url ? (
              <Image
                src={current.avatar_url}
                alt=""
                width={56}
                height={56}
                className="h-full w-full object-cover"
                unoptimized
              />
            ) : (
              <span className="flex h-full w-full items-center justify-center text-sm font-bold text-secondary">
                {initials}
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-secondary">Secretariado</p>
            <h1 className="mt-1 text-xl font-extrabold tracking-tight text-on-surface sm:text-2xl">{current.name}</h1>
            {current.linked_user_email ? (
              <p className="mt-1 text-sm text-on-surface-variant">{current.linked_user_email}</p>
            ) : (
              <p className="mt-1 text-sm text-amber-700 dark:text-amber-300">Conta ainda não vinculada — convide em Equipe</p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <SummaryChip
                icon={<ShieldCheck className="h-3.5 w-3.5" />}
                label={`Perfil ${TEMPLATE_LABEL[current.secretariado_template]}`}
              />
              <SummaryChip
                icon={<MapPin className="h-3.5 w-3.5" />}
                label={unitCountLabel}
                tone={unitsOk ? 'ok' : 'warn'}
              />
              <SummaryChip label={`${activeModuleCount} módulos ativos`} />
            </div>
            <p className="mt-3 text-xs leading-relaxed text-on-surface-variant">
              Nome, convite e validade do acesso ficam em{' '}
              <Link href="/b/dashboard/professionals" className="font-semibold text-primary hover:underline cursor-pointer">
                Equipe
              </Link>
              . Aqui você define <strong className="font-semibold text-on-surface">onde</strong> atua e{' '}
              <strong className="font-semibold text-on-surface">o que</strong> pode fazer no sistema.
            </p>
          </div>
        </div>
      </div>

      <GestaoStepSection
        step={1}
        title="Unidades de atuação"
        description="Marque as unidades em que esta pessoa opera. Isso define quais profissionais aparecem na gestão assistida e filtra a operação no painel secretariado."
      >
        <SecretariadoLocationPicker
          locations={businessLocations}
          selectedIds={locationIds}
          onChange={handleLocationChange}
          disabled={locationPending}
        />
        {!unitsOk ? (
          <p className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-900 dark:text-amber-100">
            Selecione ao menos uma unidade para liberar a operação e a gestão assistida.
          </p>
        ) : null}
      </GestaoStepSection>

      <GestaoStepSection
        step={2}
        title="Perfil de acesso"
        description="Escolha um atalho (Recepção, Master ou Admin) e ajuste módulo a módulo. Cada alteração é salva automaticamente."
      >
        <SecretariadoPermissionsPanel
          professionalId={current.id}
          initialTemplate={current.secretariado_template}
          initialOverrides={current.secretariado_module_overrides}
          onSaved={handlePermissionsSaved}
          embedded
        />
      </GestaoStepSection>
    </div>
  )
}

function SummaryChip({
  icon,
  label,
  tone = 'neutral',
}: {
  icon?: React.ReactNode
  label: string
  tone?: 'neutral' | 'ok' | 'warn'
}) {
  const toneClass =
    tone === 'ok'
      ? 'border-primary/25 bg-primary/8 text-primary'
      : tone === 'warn'
        ? 'border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-100'
        : 'border-outline-variant/30 bg-surface-container-low text-on-surface-variant'

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${toneClass}`}
    >
      {icon}
      {label}
    </span>
  )
}
