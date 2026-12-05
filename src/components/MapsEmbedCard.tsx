'use client'

import { useState } from 'react'
import { ChevronRight, MapPin } from 'lucide-react'

type MapMode = 'roadmap' | 'satellite'

export type MapsEmbedCardProps = {
  roadmapSrc: string
  /** Vista satélite só na página inteira do Google; abrimos em nova aba. */
  satelliteBrowseUrl: string
  mapsOpenUrl?: string | null
  locationName: string
  iframeTitle: string
  iframeClassName?: string
  variant: 'landing' | 'agenda'
}

function tabClasses(active: boolean, variant: 'landing' | 'agenda'): string {
  const base =
    'cursor-pointer shrink-0 px-3 py-1.5 rounded-lg border-0 bg-transparent text-[11px] font-bold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-1'

  if (variant === 'landing') {
    return active ? 'lp-maps-embed__tab lp-maps-embed__tab--active' : 'lp-maps-embed__tab'
  }

  if (active) {
    return `${base} bg-surface-container text-on-surface shadow-sm`
  }
  return `${base} text-on-surface-variant hover:text-on-surface`
}

export function MapsEmbedCard({
  roadmapSrc,
  satelliteBrowseUrl,
  mapsOpenUrl,
  locationName,
  iframeTitle,
  iframeClassName = 'w-full h-44 border-0',
  variant,
}: MapsEmbedCardProps) {
  const [mode, setMode] = useState<MapMode>('roadmap')

  const linkPrimary =
    variant === 'landing' ? 'text-[color:var(--lp-primary)]' : 'text-primary'

  const wrapBorder =
    variant === 'landing'
      ? 'border border-[color-mix(in_srgb,var(--lp-on-surface)_10%,transparent)]'
      : 'border border-outline-variant/30'

  const tabBarClass =
    variant === 'landing'
      ? 'lp-maps-embed__tab-bar'
      : 'flex items-center gap-2 px-2 py-2 border-b border-outline-variant/35 bg-outline-variant/10'

  return (
    <div className={['rounded-2xl overflow-hidden', wrapBorder].join(' ')}>
      <div className={tabBarClass}>
        <button
          type="button"
          className={tabClasses(mode === 'roadmap', variant)}
          onClick={() => setMode('roadmap')}
          aria-pressed={mode === 'roadmap'}
        >
          Mapa
        </button>
        <button
          type="button"
          className={tabClasses(mode === 'satellite', variant)}
          onClick={() => setMode('satellite')}
          aria-pressed={mode === 'satellite'}
        >
          Satélite
        </button>
      </div>

      {mode === 'roadmap' ? (
        <div className="relative">
          <iframe
            key={iframeTitle}
            title={iframeTitle}
            src={roadmapSrc}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            className={iframeClassName}
          />
          {/* Clickable overlay — opens the business location in Google Maps */}
          {mapsOpenUrl && (
            <a
              href={mapsOpenUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Abrir ${locationName} no Google Maps`}
              className="absolute inset-0 z-[2]"
            />
          )}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[3]" aria-hidden>
            <div className="from-black/85 via-black/35 to-transparent bg-gradient-to-t px-3 pt-12 pb-2.5">
              <p className="text-xs font-semibold leading-snug tracking-tight text-white line-clamp-2 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
                {locationName}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div
          className={[
            'flex flex-col items-center justify-center gap-3 px-4 py-6 text-center',
            variant === 'landing' ? 'min-h-[11rem]' : 'min-h-[9rem] bg-surface-container-low/70 dark:bg-surface-container-low/35',
          ].join(' ')}
          style={
            variant === 'landing'
              ? { color: 'var(--lp-muted)', background: 'color-mix(in srgb, var(--lp-on-surface) 4%, var(--lp-surface))' }
              : undefined
          }
        >
          <p
            className={[
              'text-xs leading-relaxed max-w-[260px] mx-auto',
              variant === 'landing' ? '' : 'text-on-surface-variant dark:text-on-surface-variant',
            ].join(' ')}
          >
            Incorporar o mapa em satélite pelo site do Google costuma não mudar a imagem aqui. Para ver a
            unidade em modo satélite, abra no Google Maps.
          </p>
          <a
            href={satelliteBrowseUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center justify-center gap-1 mx-auto cursor-pointer font-bold text-[11px] ${linkPrimary} underline underline-offset-2 hover:opacity-90`}
          >
            Abrir vista satélite <ChevronRight className="w-3 h-3 shrink-0" />
          </a>
        </div>
      )}

      {mapsOpenUrl ? (
        <a
          href={mapsOpenUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={
            [
              'flex items-center gap-2 px-3 py-2.5 cursor-pointer transition-colors group',
              variant === 'landing'
                ? 'bg-[color-mix(in_srgb,var(--lp-on-surface)_5%,transparent)] hover:bg-[color-mix(in_srgb,var(--lp-on-surface)_10%,transparent)]'
                : 'bg-surface-container-low hover:bg-surface-container',
            ].join(' ')
          }
        >
          <MapPin className={`w-3.5 h-3.5 shrink-0 ${variant === 'landing' ? 'text-[color:var(--lp-primary)]' : 'text-primary'}`} />
          <span className={`flex-1 font-bold text-[11px] ${variant === 'landing' ? 'text-[color:var(--lp-primary)]' : 'text-primary'}`}>
            Abrir no Google Maps
          </span>
          <ChevronRight className={`w-3.5 h-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 ${variant === 'landing' ? 'text-[color:var(--lp-primary)]' : 'text-primary'}`} />
        </a>
      ) : null}
    </div>
  )
}
