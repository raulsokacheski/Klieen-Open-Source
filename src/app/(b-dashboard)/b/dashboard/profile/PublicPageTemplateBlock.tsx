'use client'

import { useEffect, useState } from 'react'
import type { PublicPageTemplate } from '@/lib/actions/business'
import { TemplateSelector } from '../config/publicpage/TemplateSelector'
import { ActiveTemplateConfigLink } from './ActiveTemplateConfigLink'

interface Props {
  initialTemplate: PublicPageTemplate
  canSelectLanding?: boolean
}

export function PublicPageTemplateBlock({ initialTemplate, canSelectLanding = true }: Props) {
  const [activeTemplate, setActiveTemplate] = useState<PublicPageTemplate>(initialTemplate)

  useEffect(() => {
    setActiveTemplate(initialTemplate)
  }, [initialTemplate])

  return (
    <div className="space-y-3 pb-5 border-b border-outline-variant/30">
      <div>
        <p className="text-sm font-medium text-on-surface">Estilo da página pública</p>
        <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
          Defina qual layout os pacientes veem ao abrir seu link. A troca é reversível e nenhum dado
          é apagado.
        </p>
      </div>
      <TemplateSelector
        initialTemplate={initialTemplate}
        compact
        canSelectLanding={canSelectLanding}
        onActiveChange={setActiveTemplate}
      />
      <ActiveTemplateConfigLink template={activeTemplate} />
    </div>
  )
}
