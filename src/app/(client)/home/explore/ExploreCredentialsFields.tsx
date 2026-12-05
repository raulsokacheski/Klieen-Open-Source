'use client'

import { useMemo, useState } from 'react'
import { ProfessionPresetField } from '@/components/ProfessionPresetField'
import { SPECIALTY_AREAS, PRESET_SELECT_OTHER, PRESET_AREA_VALUES } from '@/lib/constants/health-specialties'

const exploreFieldClass =
  'w-full rounded-xl border border-outline-variant/50 bg-surface-container-low px-3 py-2.5 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary'

function parseAreaChoice(stored: string): { choice: '' | typeof PRESET_SELECT_OTHER | string; custom: string } {
  const v = (stored ?? '').trim()
  if (!v) return { choice: '', custom: '' }
  if (PRESET_AREA_VALUES.has(v)) return { choice: v, custom: '' }
  return { choice: PRESET_SELECT_OTHER, custom: v }
}

export function ExploreProfessionFilter({ value }: { value: string }) {
  return (
    <ProfessionPresetField
      defaultValue={value}
      showLabel={false}
      ariaLabel="Filtrar por profissão"
      selectClassName={exploreFieldClass}
      otherInputClassName={exploreFieldClass + ' mt-2'}
      emptyOptionLabel="Qualquer profissão"
      selectId="explore-profession-filter"
      name="profession"
      otherPlaceholder="Outro termo…"
    />
  )
}

export function ExplorePracticeAreaFilter({ value }: { value: string }) {
  const areaInitial = useMemo(() => parseAreaChoice(value), [value])
  const [areaChoice, setAreaChoice] = useState(areaInitial.choice)
  const [areaCustom, setAreaCustom] = useState(areaInitial.custom)

  const practiceAreaValue = areaChoice === PRESET_SELECT_OTHER ? areaCustom.trim() : areaChoice

  return (
    <div className="space-y-2">
      <select
        id="explore-practice-area-filter"
        aria-label="Filtrar por área de atuação"
        value={areaChoice}
        onChange={(e) => {
          const v = e.target.value
          setAreaChoice(v)
          if (v !== PRESET_SELECT_OTHER) setAreaCustom('')
        }}
        className={exploreFieldClass + ' cursor-pointer'}
      >
        <option value="">Qualquer área</option>
        {SPECIALTY_AREAS.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
        <option value={PRESET_SELECT_OTHER}>Outra (digitar)</option>
      </select>
      {areaChoice === PRESET_SELECT_OTHER && (
        <input
          type="text"
          value={areaCustom}
          onChange={(e) => setAreaCustom(e.target.value)}
          placeholder="Digite a área"
          className={exploreFieldClass}
          autoComplete="off"
        />
      )}
      <input type="hidden" name="practice_area" value={practiceAreaValue} readOnly />
    </div>
  )
}
