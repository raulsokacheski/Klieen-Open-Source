'use client'

import { MapPin } from 'lucide-react'
import type { Location } from '@/lib/actions/locations'

type Props = {
  locations: Location[]
  allLocations: boolean
  selectedIds: string[]
  onAllLocationsChange: (all: boolean) => void
  onSelectedIdsChange: (ids: string[]) => void
  disabled?: boolean
  showValidation?: boolean
}

export function ServiceLocationPicker({
  locations,
  allLocations,
  selectedIds,
  onAllLocationsChange,
  onSelectedIdsChange,
  disabled = false,
  showValidation = false,
}: Props) {
  const activeLocations = locations.filter(l => l.is_active)

  function toggleLocation(id: string) {
    if (disabled) return
    onAllLocationsChange(false)
    if (selectedIds.includes(id)) {
      onSelectedIdsChange(selectedIds.filter(x => x !== id))
    } else {
      onSelectedIdsChange([...selectedIds, id])
    }
  }

  function toggleAll(checked: boolean) {
    if (disabled) return
    onAllLocationsChange(checked)
    if (checked) onSelectedIdsChange([])
  }

  if (activeLocations.length === 0) return null

  return (
    <div className="space-y-3">
      <label
        className={[
          'flex items-center gap-3 rounded-xl border p-3 cursor-pointer transition-colors',
          allLocations
            ? 'border-primary/30 bg-primary/10 ring-1 ring-primary/20'
            : 'border-outline-variant/30 hover:bg-surface-container-high',
          disabled ? 'opacity-60 cursor-not-allowed' : '',
        ].join(' ')}
      >
        <input
          type="checkbox"
          className="h-4 w-4 rounded border-outline-variant text-primary cursor-pointer"
          checked={allLocations}
          disabled={disabled}
          onChange={e => toggleAll(e.target.checked)}
        />
        <span className="text-sm font-semibold text-on-surface">Todas as unidades</span>
      </label>

      <p className="text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant/80">
        Ou selecione uma ou mais unidades
      </p>

      <ul className="max-h-52 space-y-2 overflow-y-auto rounded-xl border border-outline-variant/30 p-2">
        {activeLocations.map(loc => {
          const checked = !allLocations && selectedIds.includes(loc.id)
          return (
            <li key={loc.id}>
              <label
                className={[
                  'flex items-center gap-3 rounded-lg p-2.5 cursor-pointer transition-colors',
                  checked ? 'bg-primary/10 ring-1 ring-primary/20' : 'hover:bg-surface-container-high',
                  disabled || allLocations ? 'opacity-60 cursor-not-allowed' : '',
                ].join(' ')}
              >
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-outline-variant text-primary cursor-pointer"
                  checked={checked}
                  disabled={disabled || allLocations}
                  onChange={() => toggleLocation(loc.id)}
                />
                <MapPin className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-on-surface">
                  {loc.name}
                  {loc.is_main ? (
                    <span className="ml-1.5 text-[10px] font-bold uppercase text-primary">Principal</span>
                  ) : null}
                </span>
              </label>
            </li>
          )
        })}
      </ul>

      {!allLocations && selectedIds.length === 0 && showValidation ? (
        <p className="text-xs text-error">Selecione ao menos uma unidade ou marque &quot;Todas as unidades&quot;.</p>
      ) : null}
    </div>
  )
}
