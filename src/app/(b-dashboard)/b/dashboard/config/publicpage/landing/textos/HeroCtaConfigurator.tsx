'use client'

import {
  HERO_CTA_TARGET_LABELS,
  HERO_CTA_TARGETS,
  getAvailableHeroCtaTargets,
  parseHeroCtaUiConfig,
  type HeroCtaUiKey,
} from '@/lib/landing-hero-ctas'
import type { LandingSectionEnabled, LandingUiTexts } from '@/lib/landing-types'

type Props = {
  ui: Record<string, string>
  onUiChange: (key: HeroCtaUiKey, value: string) => void
  sectionEnabled: LandingSectionEnabled
  hasUnits: boolean
  hasServices: boolean
}

export function HeroCtaConfigurator({
  ui,
  onUiChange,
  sectionEnabled,
  hasUnits,
  hasServices,
}: Props) {
  const ctx = { slug: '', sectionEnabled, hasUnits, hasServices }
  const available = getAvailableHeroCtaTargets(ctx)
  const config = parseHeroCtaUiConfig(ui as LandingUiTexts)

  const activeCount =
    (config.primaryEnabled ? 1 : 0) + (config.secondaryEnabled ? 1 : 0)

  return (
    <div className="space-y-4 rounded-2xl border border-outline-variant/35 bg-surface-container-low/40 p-4">
      <div>
        <p className="text-sm font-semibold text-on-surface">Botões da primeira tela</p>
        <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
          Ative até dois botões e escolha o destino de cada um. Só aparecem na página pública se a
          seção estiver ligada e houver conteúdo.
        </p>
        <p className="mt-2 text-[11px] font-medium text-outline">
          {activeCount}/2 botões ativos
        </p>
      </div>

      <HeroCtaSlotEditor
        title="Botão principal"
        enabled={config.primaryEnabled}
        onEnabledChange={(v) => onUiChange('hero_primary_enabled', v ? '1' : '0')}
        target={config.primaryTarget}
        onTargetChange={(v) => onUiChange('hero_primary_target', v)}
        available={available}
      />

      <HeroCtaSlotEditor
        title="Botão secundário"
        enabled={config.secondaryEnabled}
        onEnabledChange={(v) => onUiChange('hero_secondary_enabled', v ? '1' : '0')}
        target={config.secondaryTarget}
        onTargetChange={(v) => onUiChange('hero_secondary_target', v)}
        available={available}
      />
    </div>
  )
}

function HeroCtaSlotEditor({
  title,
  enabled,
  onEnabledChange,
  target,
  onTargetChange,
  available,
}: {
  title: string
  enabled: boolean
  onEnabledChange: (checked: boolean) => void
  target: string
  onTargetChange: (value: string) => void
  available: string[]
}) {
  return (
    <div className="space-y-3 rounded-xl border border-outline-variant/25 bg-surface-container-lowest px-3 py-3">
      <label className="flex cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => onEnabledChange(e.target.checked)}
          className="h-4 w-4 cursor-pointer rounded border-outline-variant text-primary focus:ring-primary/30"
        />
        <span className="text-sm font-medium text-on-surface">{title}</span>
      </label>

      {enabled ? (
        <div className="space-y-1.5">
          <label className="text-[11px] font-bold uppercase tracking-wide text-outline">
            Leva para
          </label>
          <select
            value={target}
            onChange={(e) => onTargetChange(e.target.value)}
            className="w-full cursor-pointer rounded-xl border border-outline-variant/40 bg-surface-container-low px-3 py-2.5 text-sm text-on-surface"
          >
            {HERO_CTA_TARGETS.map((t) => {
              const ok = available.includes(t)
              return (
                <option key={t} value={t} disabled={!ok}>
                  {HERO_CTA_TARGET_LABELS[t]}
                  {!ok ? ' — indisponível' : ''}
                </option>
              )
            })}
          </select>
        </div>
      ) : null}
    </div>
  )
}
