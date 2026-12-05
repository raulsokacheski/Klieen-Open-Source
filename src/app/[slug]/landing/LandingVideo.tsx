import type { LandingVideoFramePreset } from '@/lib/videoFramePreset'
import { LpVideoMedia } from '@/components/lp/LpVideoMedia'

interface SectionTexts {
  kicker: string | null
  title: string | null
  text: string | null
}

interface VideoBlockProps {
  id: string
  videoUrl: string
  framePreset: LandingVideoFramePreset
  posterUrl?: string | null
  texts: SectionTexts
  side?: 'left' | 'right'
  detailText?: string | null
}

function VideoBlock({
  id,
  videoUrl,
  framePreset,
  posterUrl = null,
  texts,
  side = 'left',
  detailText,
}: VideoBlockProps) {
  const kicker = texts.kicker?.trim() ?? ''
  const blockTitle = texts.title?.trim() ?? ''
  const text = texts.text?.trim() ?? ''

  const media = (
    <div className="lp-video-frame">
      <LpVideoMedia
        url={videoUrl}
        framePreset={framePreset}
        title={blockTitle}
        posterUrl={posterUrl}
      />
    </div>
  )

  const copy = (
    <div>
      {kicker ? <span className="lp-kicker">{kicker}</span> : null}
      {blockTitle ? <h2 className="lp-title">{blockTitle}</h2> : null}
      {text && <p className="lp-text mt-4">{text}</p>}
      {detailText && (
        <p
          className="mt-6 text-xs uppercase tracking-[0.18em] font-bold"
          style={{ color: 'var(--lp-primary)' }}
        >
          {detailText}
        </p>
      )}
    </div>
  )

  return (
    <section className="lp-section" id={id} data-section-key={id}>
      <div className="lp-container">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-12 items-center">
          {side === 'left' ? (
            <>
              {media}
              {copy}
            </>
          ) : (
            <>
              {copy}
              {media}
            </>
          )}
        </div>
      </div>
    </section>
  )
}

export type LandingVideoCarouselEntry = {
  url: string
  framePreset: LandingVideoFramePreset
  posterUrl?: string | null
}

interface CarouselProps {
  texts: SectionTexts
  entries: LandingVideoCarouselEntry[]
  detailText?: string | null
}

export function LandingVideoCarousel({ texts, entries, detailText }: CarouselProps) {
  if (entries.length === 0) return null

  const kicker = texts.kicker?.trim() ?? ''
  const title = texts.title?.trim() ?? ''
  const text = texts.text?.trim() ?? ''

  return (
    <section className="lp-section" id="video-carrossel" data-section-key="video_carrossel">
      <div className="lp-container">
        <div className="text-center mb-8 max-w-2xl mx-auto">
          {kicker ? <span className="lp-kicker">{kicker}</span> : null}
          {title ? <h2 className="lp-title">{title}</h2> : null}
          {text && <p className="lp-text mt-4">{text}</p>}
        </div>
      </div>
      <div className="lp-gallery-track lp-gallery-track--video lp-container">
        {entries.map((entry, idx) => (
          <div key={`${entry.url}-${idx}`} className="lp-gallery-item lp-gallery-item--video">
            <LpVideoMedia
              url={entry.url}
              framePreset={entry.framePreset}
              title={`Vídeo ${idx + 1}`}
              posterUrl={entry.posterUrl}
            />
          </div>
        ))}
      </div>
      {detailText && (
        <p
          className="text-center mt-6 text-xs uppercase tracking-[0.18em] font-bold"
          style={{ color: 'var(--lp-primary)' }}
        >
          {detailText}
        </p>
      )}
    </section>
  )
}

interface SingleProps {
  id: 'video_1' | 'video_2'
  texts: SectionTexts
  videoUrl: string
  framePreset: LandingVideoFramePreset
  posterUrl?: string | null
  detailText?: string | null
}

export function LandingVideoSingle({
  id,
  texts,
  videoUrl,
  framePreset,
  posterUrl = null,
  detailText,
}: SingleProps) {
  return (
    <VideoBlock
      id={id === 'video_1' ? 'video-1' : 'video-2'}
      videoUrl={videoUrl}
      framePreset={framePreset}
      posterUrl={posterUrl}
      texts={texts}
      side={id === 'video_1' ? 'left' : 'right'}
      detailText={detailText}
    />
  )
}
