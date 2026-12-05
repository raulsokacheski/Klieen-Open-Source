'use client'

import { useCallback, useState } from 'react'
import {
  Building2,
  Film,
  Images,
  BriefcaseBusiness,
  Users,
  Sparkles,
  Type,
  ListOrdered,
  Link2,
  MessageCircle,
  type LucideIcon,
} from 'lucide-react'
import type { HeroCtaUiKey } from '@/lib/landing-hero-ctas'
import type { LandingSectionEnabled, LandingSettings } from '@/lib/landing-types'
import { HeroCtaConfigurator } from './HeroCtaConfigurator'
import { ProfileAutoSaveStatus } from '@/app/(b-dashboard)/b/dashboard/profile/ProfileAutoSaveStatus'
import { useDebouncedAutoSave } from '@/app/(b-dashboard)/b/dashboard/profile/useDebouncedAutoSave'
import { useDeferredRouteRefresh } from '@/app/(b-dashboard)/b/dashboard/profile/useDeferredRouteRefresh'
import { AboutSectionImageUpload } from './AboutSectionImageUpload'
import { LandingTextField, LandingUiField } from './LandingTextField'
import { TextsFormSubNav } from './TextsFormSubNav'
import {
  ABOUT_FIELDS,
  HERO_FIELDS,
  LP_SECTION_GROUPS,
  UI_GROUPS,
  type TextFieldKey,
  type TextsFormTab,
  type UiFieldKey,
} from './textsFormConfig'
import {
  buildInitialTextsPayload,
  saveTextsPayload,
  type TextsSavePayload,
} from './textsFormState'

interface Props {
  settings: LandingSettings
  userId: string
  showAdminMediaMeta?: boolean
  hasUnits: boolean
  hasServices: boolean
  sectionEnabled: LandingSectionEnabled
}

const SECTION_GROUP_DESCRIPTIONS: Record<string, string> = {
  Unidades: 'Textos da parte que mostra endereços, horários e formas de contato das unidades.',
  Galeria: 'Textos da seção com fotos da página.',
  'Vídeo': 'Textos que aparecem junto do vídeo ou carrossel.',
  Serviços: 'Textos da parte que apresenta os serviços oferecidos.',
  Profissionais: 'Textos da seção que apresenta a equipe.',
}

const SECTION_GROUP_ICONS: Record<string, LucideIcon> = {
  Unidades: Building2,
  Galeria: Images,
  'Vídeo': Film,
  Serviços: BriefcaseBusiness,
  Profissionais: Users,
}

const UI_GROUP_DESCRIPTIONS: Record<string, string> = {
  Menu: 'Nomes da navegação principal, do menu mobile e da barra inferior.',
  Botões: 'Textos dos botões e links de contato espalhados pela página.',
  'Mensagens com nome da unidade':
    'Essas frases são automáticas e mostram como o nome da unidade entra no texto.',
  Outros: 'Mensagens de apoio, avisos, rodapé e textos auxiliares da landing.',
}

const UI_GROUP_ICONS: Record<string, LucideIcon> = {
  Menu: ListOrdered,
  Botões: Link2,
  'Mensagens com nome da unidade': MessageCircle,
  Outros: Type,
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-xs font-bold uppercase tracking-widest text-outline">{children}</p>
  )
}

function FieldGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-1 md:grid-cols-2 gap-3">{children}</div>
}

function GroupCard({
  title,
  description,
  icon: Icon,
  children,
}: {
  title: string
  description: string
  icon: LucideIcon
  children: React.ReactNode
}) {
  return (
    <div className="space-y-4 rounded-2xl border border-outline-variant/35 bg-surface-container-low/30 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Icon className="h-4 w-4" aria-hidden />
        </span>
        <div className="space-y-1">
          <p className="text-sm font-semibold text-on-surface">{title}</p>
          <p className="text-xs leading-relaxed text-on-surface-variant">{description}</p>
        </div>
      </div>
      {children}
    </div>
  )
}

export function TextsForm({
  settings,
  userId,
  showAdminMediaMeta = false,
  hasUnits,
  hasServices,
  sectionEnabled,
}: Props) {
  const refreshRoute = useDeferredRouteRefresh()
  const [activeTab, setActiveTab] = useState<TextsFormTab>('hero')
  const [payload, setPayload] = useState<TextsSavePayload>(() =>
    buildInitialTextsPayload(settings),
  )

  const performSave = useCallback(async (values: TextsSavePayload) => saveTextsPayload(values), [])

  const { status, errorMessage } = useDebouncedAutoSave({
    values: payload,
    save: performSave,
    onSuccess: refreshRoute,
  })

  const setText = useCallback((key: TextFieldKey, value: string) => {
    setPayload((prev) => ({
      ...prev,
      texts: { ...prev.texts, [key]: value },
    }))
  }, [])

  const setUi = useCallback((key: UiFieldKey | HeroCtaUiKey, value: string) => {
    setPayload((prev) => ({
      ...prev,
      ui: { ...prev.ui, [key]: value },
    }))
  }, [])

  return (
    <div className="space-y-5 p-4 sm:p-6">
      <ProfileAutoSaveStatus status={status} errorMessage={errorMessage} />

      <TextsFormSubNav active={activeTab} onChange={setActiveTab} />

      {activeTab === 'hero' && (
        <section className="space-y-4">
          <SectionTitle>Primeira tela</SectionTitle>
          <GroupCard
            title="Chamada principal"
            description="Edite os textos que aparecem logo no topo da página, incluindo os botões principais."
            icon={Sparkles}
          >
            <FieldGrid>
              {HERO_FIELDS.map((field) => (
                <LandingTextField
                  key={field.key}
                  field={field}
                  value={payload.texts[field.key]}
                  onChange={(v) => setText(field.key, v)}
                />
              ))}
            </FieldGrid>
            <HeroCtaConfigurator
              ui={payload.ui}
              onUiChange={setUi}
              sectionEnabled={sectionEnabled}
              hasUnits={hasUnits}
              hasServices={hasServices}
            />
          </GroupCard>
        </section>
      )}

      {activeTab === 'sobre' && (
        <section className="space-y-5">
          <SectionTitle>Sobre a clínica</SectionTitle>
          <GroupCard
            title="Texto de apresentação"
            description="Edite o conteúdo que apresenta a clínica para quem visita a página."
            icon={Type}
          >
            <FieldGrid>
              {ABOUT_FIELDS.map((field) => (
                <LandingTextField
                  key={field.key}
                  field={field}
                  value={payload.texts[field.key]}
                  onChange={(v) => setText(field.key, v)}
                />
              ))}
            </FieldGrid>
          </GroupCard>
          <GroupCard
            title="Imagem da apresentação"
            description="Escolha a imagem que acompanha o texto da seção Sobre."
            icon={Images}
          >
            <AboutSectionImageUpload
              userId={userId}
              initialUrl={settings.about_image_url}
              showAdminMediaMeta={showAdminMediaMeta}
            />
          </GroupCard>
        </section>
      )}

      {activeTab === 'secoes' && (
        <section className="space-y-6">
          <SectionTitle>Outras partes da página</SectionTitle>
          <p className="text-sm leading-relaxed text-on-surface-variant">
            Edite os textos das outras partes da landing. Cada card abaixo corresponde a uma área
            visível da página pública.
          </p>
          {LP_SECTION_GROUPS.map((group) => (
            <GroupCard
              key={group.title}
              title={group.title}
              description={
                SECTION_GROUP_DESCRIPTIONS[group.title] ?? 'Personalize os textos desta seção.'
              }
              icon={SECTION_GROUP_ICONS[group.title] ?? Type}
            >
              <FieldGrid>
                {group.fields.map((field) => (
                  <LandingTextField
                    key={field.key}
                    field={field}
                    value={payload.texts[field.key]}
                    onChange={(v) => setText(field.key, v)}
                  />
                ))}
              </FieldGrid>
            </GroupCard>
          ))}
        </section>
      )}

      {activeTab === 'interface' && (
        <section className="space-y-6">
          <SectionTitle>Menu e botões</SectionTitle>
          <p className="text-sm leading-relaxed text-on-surface-variant">
            Ajuste os textos que aparecem no menu, nos botões e em mensagens de apoio da página.
          </p>
          {UI_GROUPS.map((group) => (
            <GroupCard
              key={group.title}
              title={group.title}
              description={UI_GROUP_DESCRIPTIONS[group.title] ?? 'Personalize estes textos da interface.'}
              icon={UI_GROUP_ICONS[group.title] ?? Type}
            >
              <FieldGrid>
                {group.fields.map((field) => (
                  <LandingUiField
                    key={field.key}
                    field={field}
                    value={payload.ui[field.key]}
                    onChange={(v) => setUi(field.key, v)}
                  />
                ))}
              </FieldGrid>
            </GroupCard>
          ))}
        </section>
      )}
    </div>
  )
}
