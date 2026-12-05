'use client'

import { useState } from 'react'
import { BrazilStateCityFields } from '@/components/BrazilStateCityFields'

const labelClass =
  'mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-on-surface-variant'

const fieldClass =
  'w-full min-h-11 rounded-xl border border-outline-variant/50 bg-surface-container-low px-3 py-2.5 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary'

type Props = {
  defaultState: string
  defaultCity: string
  className?: string
}

export function ExploreLocationFields({ defaultState, defaultCity, className }: Props) {
  const [uf, setUf] = useState(() => (defaultState ?? '').trim().toUpperCase())
  const [city, setCity] = useState(() => (defaultCity ?? '').trim())

  return (
    <div className={className ?? 'grid grid-cols-1 gap-3 md:col-span-2 md:grid-cols-2'}>
      <BrazilStateCityFields
        stateUf={uf}
        city={city}
        onStateUfChange={setUf}
        onCityChange={setCity}
        fieldClass={fieldClass}
        labelClass={labelClass}
        errorTextClass="mt-1 block text-xs text-error"
        nameState="state"
        nameCity="city"
        listboxId="explore-city-suggestions"
        includeAllStateOption
        includeAllCitiesOption
        submitCityAsHidden
        showDica
        dicaText="Dica: selecione uma cidade da lista para resultados mais precisos."
        helpTextClass="mt-1 text-xs leading-4 text-on-surface-variant"
        suggestionListClass="absolute left-0 right-0 z-20 mt-1 max-h-56 overflow-y-auto rounded-xl border border-outline-variant/50 bg-surface-container-lowest py-1 shadow-lg"
        suggestionItemHighlightClass="bg-primary/10 text-on-surface"
        suggestionItemClass="text-on-surface hover:bg-surface-container-high"
        loaderIconClass="text-outline"
      />
    </div>
  )
}
