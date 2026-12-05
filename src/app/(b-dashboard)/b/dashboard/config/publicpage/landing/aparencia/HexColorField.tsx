'use client'

import { isValidHex } from '@/lib/landing-palettes'

interface Props {
  label: string
  value: string
  fallbackHex: string
  valid: boolean
  placeholder?: string
  onChange: (value: string) => void
  onClear?: () => void
}

export function HexColorField({
  label,
  value,
  fallbackHex,
  valid,
  placeholder = 'Opcional',
  onChange,
  onClear,
}: Props) {
  const pickerValue = isValidHex(value.trim()) ? value.trim() : fallbackHex

  return (
    <div>
      <p className="text-xs font-semibold text-on-surface mb-2">{label}</p>
      <div className="flex items-center gap-2 flex-wrap">
        <input
          type="color"
          value={pickerValue}
          onChange={(e) => onChange(e.target.value)}
          className="w-10 h-10 rounded-lg border border-outline-variant/40 cursor-pointer bg-transparent"
          aria-label={label}
        />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={[
            'rounded-lg border px-2 py-1.5 text-xs font-mono flex-1 min-w-[8rem] bg-surface-container-lowest',
            valid ? 'border-outline-variant/40' : 'border-error',
          ].join(' ')}
          aria-invalid={!valid}
        />
        {value && onClear && (
          <button
            type="button"
            onClick={onClear}
            className="text-[11px] text-on-surface-variant hover:text-primary cursor-pointer"
          >
            Padrão
          </button>
        )}
      </div>
    </div>
  )
}
