'use client'

import { useRouter } from 'next/navigation'
import { ChevronDown } from 'lucide-react'

export interface SectionSelectOption {
  value: string
  label: string
}

interface Props {
  label: string
  options: SectionSelectOption[]
  value: string
  buildHref: (value: string) => string
  className?: string
}

export function ProfileSectionSelect({ label, options, value, buildHref, className = '' }: Props) {
  const router = useRouter()

  return (
    <div className={`sm:hidden ${className}`}>
      <label className="mb-1.5 block text-xs font-semibold text-on-surface-variant">{label}</label>
      <div className="relative">
        <select
          value={value}
          onChange={e => router.push(buildHref(e.target.value))}
          className="w-full appearance-none rounded-xl border border-outline-variant/50 bg-surface-container-high py-2.5 pl-3 pr-10 text-sm font-medium text-on-surface cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary"
          aria-label={label}
        >
          {options.map(opt => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-outline"
          aria-hidden
        />
      </div>
    </div>
  )
}
