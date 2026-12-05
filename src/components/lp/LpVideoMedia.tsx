'use client'

import { landingDisplayImageUrl, landingDisplayVideoUrl } from '@/lib/safeMediaUrl'
import {
  normalizeLandingVideoFramePreset,
  videoShellStyle,
  type LandingVideoFramePreset,
} from '@/lib/videoFramePreset'
import { getYoutubeEmbedSrc, isYoutubeUrl } from '@/lib/youtube-embed'

type Props = {
  url: string
  className?: string
  frameClassName?: string
  title?: string
  framePreset?: LandingVideoFramePreset
  /** Capa para vídeo em arquivo (upload); mesmas regras de imagem LP. */
  posterUrl?: string | null
}

/**
 * Vídeo LP: proporção vem do preset salvo (inferido no upload ou escolhido no painel).
 */
export function LpVideoMedia({
  url,
  className = '',
  frameClassName = '',
  title = 'Vídeo',
  framePreset: framePresetProp,
  posterUrl = null,
}: Props) {
  const preset = normalizeLandingVideoFramePreset(framePresetProp ?? '16:9')
  const trimmed = url.trim()
  const shellStyle = videoShellStyle(preset)

  if (!trimmed) return null

  if (isYoutubeUrl(trimmed)) {
    const embed = getYoutubeEmbedSrc(trimmed)
    if (!embed) {
      return (
        <div
          className={`flex items-center justify-center bg-black/80 text-white/70 text-xs p-4 ${frameClassName} ${className}`}
        >
          Link do YouTube inválido.
        </div>
      )
    }
    const ytShell = videoShellStyle(preset)
    return (
      <div
        className={`lp-video-embed relative overflow-hidden bg-transparent ${frameClassName}`}
        style={ytShell}
        data-lp-aspect={preset}
        data-lp-aspect-source="youtube"
        data-lp-frame-preset={preset}
      >
        <iframe
          src={embed}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          className="absolute inset-0 h-full w-full border-0"
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
    )
  }

  const fileSrc = landingDisplayVideoUrl(trimmed)
  if (!fileSrc) {
    return (
      <div
        className={`flex items-center justify-center bg-black/80 text-white/70 text-xs p-4 text-center px-3 ${frameClassName} ${className}`}
      >
        URL de vídeo não permitida nesta página.
      </div>
    )
  }

  const posterSrc = landingDisplayImageUrl(posterUrl ?? undefined)

  return (
    <div
      className={`lp-video-embed relative overflow-hidden bg-transparent ${frameClassName}`}
      style={shellStyle}
      data-lp-aspect={preset}
      data-lp-aspect-source="preset"
      data-lp-frame-preset={preset}
    >
      <video
        src={fileSrc}
        poster={posterSrc ?? undefined}
        controls
        playsInline
        preload={posterSrc ? 'metadata' : 'none'}
        className={`absolute inset-0 h-full w-full object-cover object-center ${className}`}
      />
    </div>
  )
}
