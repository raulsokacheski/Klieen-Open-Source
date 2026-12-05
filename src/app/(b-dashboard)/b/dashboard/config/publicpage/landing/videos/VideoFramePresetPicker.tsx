'use client'

import {
  LANDING_VIDEO_FRAME_LABELS,
  LANDING_VIDEO_FRAME_PRESETS,
  type LandingVideoFramePreset,
} from '@/lib/videoFramePreset'

/** Miniatura estática da proporção (sem carregar vídeo). */
function PresetGlyph({ preset }: { preset: LandingVideoFramePreset }) {
  const cls =
    preset === '21:9'
      ? 'w-10 h-3'
      : preset === '16:9'
        ? 'w-9 h-5'
        : preset === '4:3'
          ? 'w-8 h-6'
          : preset === '1:1'
            ? 'w-6 h-6'
            : preset === '9:16'
              ? 'w-4 h-8'
              : 'w-8 h-6'

  return (
    <span
      className={`inline-block rounded-sm border-2 border-primary/70 bg-primary/15 ${cls}`}
      aria-hidden
    />
  )
}

interface Props {
  value: LandingVideoFramePreset
  disabled?: boolean
  onChange: (preset: LandingVideoFramePreset) => void
}

export function VideoFramePresetPicker({ value, disabled, onChange }: Props) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-[11px] font-semibold text-on-surface">Formato na página</legend>
      <p className="text-[10px] text-on-surface-variant leading-snug">
        Ao <strong className="text-on-surface font-medium">enviar um arquivo</strong>, sugerimos o formato pela resolução do vídeo.
        Você pode ajustar manualmente aqui antes ou depois do envio.
      </p>
      <div className="flex flex-wrap gap-1.5">
        {LANDING_VIDEO_FRAME_PRESETS.map((preset) => {
          const active = value === preset
          return (
            <button
              key={preset}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => onChange(preset)}
              title={LANDING_VIDEO_FRAME_LABELS[preset]}
              className={[
                'flex flex-col items-center gap-1 rounded-xl border px-2 py-2 min-w-[4.5rem] cursor-pointer transition-colors',
                active
                  ? 'border-primary bg-primary/10 shadow-sm'
                  : 'border-outline-variant/40 hover:border-primary/35 bg-surface-container-low/40',
                disabled ? 'opacity-50 cursor-not-allowed' : '',
              ].join(' ')}
            >
              <PresetGlyph preset={preset} />
              <span className="text-[9px] font-bold text-on-surface leading-none text-center">{preset}</span>
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}
