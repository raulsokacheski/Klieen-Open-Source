'use client'

import { Check, Stethoscope, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import {
  PROFESSIONAL_FICHA_CATALOG,
  type ProfessionalFichaCatalogEntry,
} from './professional-ficha-catalog'

const RECORDS_BASE = '/b/dashboard/records'

interface Props {
  onClose: () => void
}

function CatalogCard({
  entry,
  onSelect,
}: {
  entry: ProfessionalFichaCatalogEntry
  onSelect: (entry: ProfessionalFichaCatalogEntry) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(entry)}
      className="group flex w-full cursor-pointer flex-col rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-4 text-left transition-all hover:border-primary/40 hover:shadow-md"
    >
      <div className="flex items-start gap-3">
        <span
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
          style={{ backgroundColor: `${entry.accentColor}22` }}
        >
          <Stethoscope className="h-5 w-5" style={{ color: entry.accentColor }} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-on-surface">{entry.name}</p>
          <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">{entry.description}</p>
        </div>
      </div>
      <ul className="mt-3 space-y-1.5 border-t border-outline-variant/20 pt-3">
        {entry.highlights.map(item => (
          <li key={item} className="flex items-start gap-2 text-[11px] text-on-surface-variant">
            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
            <span>{item}</span>
          </li>
        ))}
      </ul>
      <span className="mt-3 text-xs font-semibold text-primary opacity-0 transition-opacity group-hover:opacity-100">
        Usar este modelo →
      </span>
    </button>
  )
}

export function ProfessionalFichaPickerDialog({ onClose }: Props) {
  const router = useRouter()

  function handleSelect(entry: ProfessionalFichaCatalogEntry) {
    router.replace(`${RECORDS_BASE}?nova=profissional&tipo=${entry.id}`, { scroll: false })
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="professional-ficha-picker-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-inverse-surface/50 p-4 backdrop-blur-sm"
      onClick={e => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xl">
        <div className="flex items-start justify-between border-b border-outline-variant/20 p-5">
          <div>
            <h2 id="professional-ficha-picker-title" className="text-base font-bold text-on-surface">
              Ficha de profissionais
            </h2>
            <p className="mt-1 text-sm text-on-surface-variant">
              Escolha o modelo disponível. Depois você define o nome e as seções da ficha.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-surface-container"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-5">
          {PROFESSIONAL_FICHA_CATALOG.map(entry => (
            <CatalogCard key={entry.id} entry={entry} onSelect={handleSelect} />
          ))}
        </div>

        {PROFESSIONAL_FICHA_CATALOG.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-on-surface-variant">
            Nenhum modelo de ficha de profissionais disponível no momento.
          </p>
        ) : null}
      </div>
    </div>
  )
}
