import { Palette, Type, ListOrdered, Images, Film } from 'lucide-react'
import {
  withSectionEnabledDefaults,
  type LandingSettings,
  type LandingGalleryItem,
  type LandingVideoItem,
} from '@/lib/landing-types'
import { AppearanceForm } from '../config/publicpage/landing/aparencia/AppearanceForm'
import { TextsForm } from '../config/publicpage/landing/textos/TextsForm'
import { SectionsSortable } from '../config/publicpage/landing/secoes/SectionsSortable'
import { GalleryManager } from '../config/publicpage/landing/galeria/GalleryManager'
import { VideosManager } from '../config/publicpage/landing/videos/VideosManager'
import { LandingQuickAccessNav } from './LandingQuickAccessNav'
import type { LandingSection } from './profileTabUtils'
import { withLandingTextDefaults } from '@/lib/landing-texts'

type GalleryItem = LandingGalleryItem
type VideoItem = LandingVideoItem

interface Props {
  section: LandingSection
  userId: string
  settings: LandingSettings
  galleryItems: GalleryItem[]
  videoItems: VideoItem[]
  hasUnits: boolean
  hasServices: boolean
  showAdminMediaMeta?: boolean
}

const SECTION_HEADERS: Record<
  LandingSection,
  { title: string; description?: string; Icon: typeof Palette }
> = {
  aparencia: {
    title: 'Aparência',
    Icon: Palette,
  },
  textos: {
    title: 'Textos',
    Icon: Type,
  },
  secoes: {
    title: 'Seções da Landing Page',
    description: 'Arraste para reordenar. Desmarque para ocultar a seção.',
    Icon: ListOrdered,
  },
  galeria: {
    title: 'Galeria de imagens',
    description: 'Até 9 fotos · PNG, JPG ou WebP (otimizamos para WebP).',
    Icon: Images,
  },
  videos: {
    title: 'Vídeos da Landing Page',
    description: 'Carrossel com até 3 vídeos curtos + 2 destaques individuais. Tamanho máximo: 30MB por arquivo.',
    Icon: Film,
  },
}

function SectionCard({
  section,
  children,
}: {
  section: LandingSection
  children: React.ReactNode
}) {
  const { title, description, Icon } = SECTION_HEADERS[section]
  return (
    <div className="rounded-3xl border border-outline-variant/50 bg-surface-container-lowest overflow-hidden shadow-[0_8px_20px_rgba(0,80,97,0.07)]">
      <div className="flex items-center gap-3 border-b border-outline-variant/30 bg-surface-container-low/50 px-4 py-3 sm:px-6">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="w-3.5 h-3.5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-on-surface">{title}</h2>
          {description ? (
            <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">{description}</p>
          ) : null}
        </div>
      </div>
      {children}
    </div>
  )
}

export function LandingProfilePanel({
  section,
  userId,
  settings,
  galleryItems,
  videoItems,
  hasUnits,
  hasServices,
  showAdminMediaMeta = false,
}: Props) {
  const effectiveSettings = withLandingTextDefaults(settings, { hasUnits })
  const sectionEnabled = withSectionEnabledDefaults(settings.section_enabled)

  return (
    <div className="space-y-4">
      <LandingQuickAccessNav activeSection={section} />

      {section === 'aparencia' && (
        <SectionCard section="aparencia">
          <AppearanceForm
            userId={userId}
            initialHeaderLogoUrl={settings.landing_header_logo_url}
            initialHeaderLogoLayout={settings.landing_header_logo_layout}
            initialHeaderLogoEnabled={settings.landing_header_logo_enabled}
            initialHeroLogoUrl={settings.landing_hero_logo_url}
            initialHeroLogoLayout={settings.landing_hero_logo_layout}
            initialHeroLogoEnabled={settings.landing_hero_logo_enabled}
            initialPreset={settings.palette_preset}
            initialPrimaryHex={settings.palette_primary_hex}
            initialLpButtonHex={settings.lp_button_primary_hex}
            initialLpHeaderBgHex={settings.lp_header_bg_hex}
            initialLpHeaderTextHex={settings.lp_header_text_hex}
            initialLpHeaderCtaBgHex={settings.lp_header_cta_bg_hex}
            initialLpHeaderCtaTextHex={settings.lp_header_cta_text_hex}
            initialLpHeaderCtaAnimation={settings.lp_header_cta_animation}
          />
        </SectionCard>
      )}

      {section === 'textos' && (
        <SectionCard section="textos">
          <TextsForm
            settings={effectiveSettings}
            userId={userId}
            showAdminMediaMeta={showAdminMediaMeta}
            hasUnits={hasUnits}
            hasServices={hasServices}
            sectionEnabled={sectionEnabled}
          />
        </SectionCard>
      )}

      {section === 'secoes' && (
        <SectionCard section="secoes">
          <SectionsSortable
            initialOrder={settings.section_order}
            initialEnabled={settings.section_enabled}
          />
        </SectionCard>
      )}

      {section === 'galeria' && (
        <SectionCard section="galeria">
          <GalleryManager
            userId={userId}
            initialItems={galleryItems}
            showAdminMediaMeta={showAdminMediaMeta}
          />
        </SectionCard>
      )}

      {section === 'videos' && (
        <SectionCard section="videos">
          <VideosManager userId={userId} initialVideos={videoItems} showAdminMediaMeta={showAdminMediaMeta} />
        </SectionCard>
      )}
    </div>
  )
}
