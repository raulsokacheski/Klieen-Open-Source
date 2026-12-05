'use client'

import { MapPin } from 'lucide-react'

export type SecretariadoLocationOption = {
  id: string
  name: string
  is_main: boolean
}

type Props = {
  locations: SecretariadoLocationOption[]
  selectedIds: string[]
  onChange: (ids: string[]) => void
  disabled?: boolean
}

export function SecretariadoLocationPicker({
  locations,
  selectedIds,
  onChange,
  disabled = false,
}: Props) {
  const activeLocations = locations.filter((l) => l.id)

  function toggle(id: string) {
    if (disabled) return
    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter((x) => x !== id))
    } else {
      onChange([...selectedIds, id])
    }
  }

  if (activeLocations.length === 0) {
    return (
      <p className="text-xs text-on-surface-variant leading-relaxed rounded-xl border border-dashed border-outline-variant/50 p-3">
        Cadastre ao menos uma unidade ativa em{' '}
        <span className="font-semibold text-on-surface">Unidades</span> antes de criar um secretariado.
      </p>
    )
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-on-surface-variant/80 leading-relaxed">
        Marque em quais unidades esta pessoa poderá ver e operar a agenda.
      </p>
      <ul className="space-y-2 max-h-48 overflow-y-auto rounded-xl border border-outline-variant/30 p-2">
        {activeLocations.map((loc) => {
          const checked = selectedIds.includes(loc.id)
          return (
            <li key={loc.id}>
              <label
                className={[
                  'flex items-center gap-3 p-2.5 rounded-lg cursor-pointer transition-colors',
                  checked ? 'bg-primary/10 ring-1 ring-primary/20' : 'hover:bg-surface-container-high',
                  disabled ? 'opacity-60 cursor-not-allowed' : '',
                ].join(' ')}
              >
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-outline-variant text-primary cursor-pointer"
                  checked={checked}
                  disabled={disabled}
                  onChange={() => toggle(loc.id)}
                />
                <MapPin className="w-4 h-4 text-primary shrink-0" />
                <span className="text-sm font-medium text-on-surface truncate flex-1">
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
      {selectedIds.length === 0 && (
        <p className="text-xs text-error">Selecione ao menos uma unidade.</p>
      )}
    </div>
  )
}
