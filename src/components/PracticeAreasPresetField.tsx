'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  PRESET_AREA_VALUES,
  getPracticeAreasForProfession,
} from '@/lib/constants/health-specialties'

export type PracticeAreasPresentation = 'checkboxes' | 'dropdown'

type Props = {
  defaultValues: string[] | null | undefined
  /** Profissão já resolvida (igual ao hidden de profissão), para filtrar checkboxes. */
  professionForAreas?: string
  /** Dropdown compacto + chips ou lista de checkboxes. */
  presentation?: PracticeAreasPresentation
  /** Classes do `<select>` do dropdown; por padrão deriva de `otherInputClassName` (sem `mt-2`). */
  dropdownClassName?: string
  showLabel?: boolean
  label?: string
  labelClassName?: string
  checkboxRowClassName?: string
  otherInputClassName: string
  otherPlaceholder?: string
  ariaLabel?: string
  /** Dispara quando a lista efetiva de áreas muda (hidden inputs), para autosave. */
  onValuesChange?: () => void
}

/** Separa presets visíveis para a profissão do texto livre (inclui presets “fora da lista” da profissão). */
function computeInitialSplit(
  values: string[],
  professionForAreas: string,
): { presets: Set<string>; other: string } {
  const visible = new Set(getPracticeAreasForProfession(professionForAreas))
  const presets = new Set<string>()
  const custom: string[] = []
  for (const v of values) {
    const t = v.trim()
    if (!t) continue
    if (PRESET_AREA_VALUES.has(t)) {
      if (visible.has(t)) presets.add(t)
      else custom.push(t)
    } else {
      custom.push(t)
    }
  }
  return { presets, other: custom.join(', ') }
}

export function PracticeAreasPresetField({
  defaultValues,
  professionForAreas = '',
  presentation = 'dropdown',
  dropdownClassName,
  showLabel = true,
  label = 'Áreas de atuação',
  labelClassName = '',
  checkboxRowClassName,
  otherInputClassName,
  otherPlaceholder = 'Outras áreas (separadas por vírgula)',
  ariaLabel,
  onValuesChange,
}: Props) {
  const normalizedDefaults = useMemo(
    () => [...new Set((defaultValues ?? []).map((s) => s.trim()).filter(Boolean))],
    [defaultValues],
  )

  const [presetSet, setPresetSet] = useState(() =>
    computeInitialSplit(normalizedDefaults, professionForAreas).presets,
  )
  const [other, setOther] = useState(() =>
    computeInitialSplit(normalizedDefaults, professionForAreas).other,
  )
  const [otherFieldOpen, setOtherFieldOpen] = useState(() => {
    const o = computeInitialSplit(normalizedDefaults, professionForAreas).other
    return o.trim().length > 0
  })
  const [dropdownValue, setDropdownValue] = useState('')

  const visibleAreas = useMemo(
    () => [...getPracticeAreasForProfession(professionForAreas)],
    [professionForAreas],
  )

  useEffect(() => {
    const allowed = new Set(getPracticeAreasForProfession(professionForAreas))
    setPresetSet((prev) => {
      const next = new Set<string>()
      const bumped: string[] = []
      for (const a of prev) {
        if (allowed.has(a)) next.add(a)
        else bumped.push(a)
      }
      if (bumped.length) {
        setOther((o) => {
          const parts = o
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
          return [...new Set([...parts, ...bumped])].join(', ')
        })
        setOtherFieldOpen(true)
      }
      return next
    })
  }, [professionForAreas])

  function toggle(area: string) {
    setPresetSet((prev) => {
      const n = new Set(prev)
      if (n.has(area)) n.delete(area)
      else n.add(area)
      return n
    })
  }

  function removePreset(area: string) {
    setPresetSet((prev) => {
      const n = new Set(prev)
      n.delete(area)
      return n
    })
  }

  const otherTokens = otherFieldOpen
    ? other
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : []
  const allValues = [...new Set([...presetSet, ...otherTokens])]

  useEffect(() => {
    onValuesChange?.()
  }, [allValues.join('\0'), onValuesChange])

  const dropdownControlClass =
    dropdownClassName ?? otherInputClassName.replace(/\bmt-2\b/g, ' ').trim()

  const remainingPresetOptions = useMemo(
    () => visibleAreas.filter((a) => !presetSet.has(a)),
    [visibleAreas, presetSet],
  )

  return (
    <fieldset className="space-y-3">
      {showLabel && (
        <legend className={`${labelClassName} mb-2`}>{label}</legend>
      )}
      {!showLabel && <span className="sr-only">{ariaLabel ?? label}</span>}
      {presentation === 'dropdown' ? (
        <>
          {visibleAreas.length === 0 ? (
            <p className="text-xs text-on-surface-variant leading-relaxed">
              Selecione uma profissão para ver as áreas sugeridas.
            </p>
          ) : (
            <div className="space-y-2">
              <select
                value={dropdownValue}
                disabled={remainingPresetOptions.length === 0}
                onChange={(e) => {
                  const v = e.target.value
                  if (!v) return
                  setPresetSet((prev) => new Set([...prev, v]))
                  setDropdownValue('')
                }}
                className={`${dropdownControlClass} w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-60`}
                aria-label={ariaLabel ?? label}
              >
                <option value="">
                  {remainingPresetOptions.length === 0
                    ? 'Todas as áreas da lista foram adicionadas'
                    : 'Adicionar área…'}
                </option>
                {remainingPresetOptions.map((area) => (
                  <option key={area} value={area}>
                    {area}
                  </option>
                ))}
              </select>
              {presetSet.size > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {[...presetSet].map((area) => (
                    <span
                      key={area}
                      className="inline-flex max-w-full items-center gap-0.5 rounded-lg border border-outline-variant/60 bg-surface-container-high py-0.5 pl-2 pr-1 text-xs text-on-surface"
                    >
                      <span className="min-w-0 truncate">{area}</span>
                      <button
                        type="button"
                        onClick={() => removePreset(area)}
                        className="shrink-0 cursor-pointer rounded p-0.5 text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
                        aria-label={`Remover ${area}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-on-surface-variant">
                  Escolha na lista acima para incluir uma área.
                </p>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="grid grid-cols-1 gap-1 sm:grid-cols-2 sm:gap-x-3 max-h-56 overflow-y-auto pr-1">
          {visibleAreas.map((area) => (
            <label
              key={area}
              className={`flex cursor-pointer items-start gap-2 text-sm text-on-surface ${checkboxRowClassName ?? ''}`}
            >
              <input
                type="checkbox"
                checked={presetSet.has(area)}
                onChange={() => toggle(area)}
                className="mt-1 rounded border-outline-variant text-primary focus:ring-primary"
              />
              <span>{area}</span>
            </label>
          ))}
        </div>
      )}
      <label
        className={`flex cursor-pointer items-start gap-2 text-sm text-on-surface ${checkboxRowClassName ?? ''}`}
      >
        <input
          type="checkbox"
          checked={otherFieldOpen}
          onChange={(e) => {
            const on = e.target.checked
            setOtherFieldOpen(on)
            if (!on) setOther('')
          }}
          className="mt-1 rounded border-outline-variant text-primary focus:ring-primary"
        />
        <span>Outras áreas (especificar)</span>
      </label>
      {otherFieldOpen && (
        <input
          type="text"
          value={other}
          onChange={(e) => setOther(e.target.value)}
          placeholder={otherPlaceholder}
          className={otherInputClassName}
          autoComplete="off"
          aria-label={ariaLabel ? `${ariaLabel} — texto livre` : undefined}
        />
      )}
      {allValues.map((v, i) => (
        <input type="hidden" name="practice_areas" value={v} key={`${v}-${i}`} readOnly />
      ))}
    </fieldset>
  )
}
