import { Settings2, Globe2, Clock4 } from 'lucide-react'

export const metadata = { title: 'Configurações — Geral' }

export default function GeralPage() {
  return (
    <div className="overflow-hidden rounded-2xl bg-surface-container-lowest shadow-ambient dark:bg-surface-container-lowest space-y-4 sm:space-y-6">
      {/* Section header */}
      <div className="flex items-center gap-3 px-4 pt-4 sm:px-6 sm:pt-6">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-fixed/20 text-primary">
          <Settings2 className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-bold text-on-surface">Geral</h2>
          <p className="text-xs text-on-surface-variant">Preferências gerais do sistema</p>
        </div>
      </div>

      {/* Idioma */}
      <div className="flex flex-col gap-3 border-t border-outline-variant/30 px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6 sm:border-t-0 sm:px-6 sm:py-0">
        <div className="flex min-w-0 items-start gap-3">
          <Globe2 className="mt-0.5 h-4 w-4 shrink-0 text-on-surface-variant" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-on-surface">Idioma</p>
            <p className="mt-0.5 text-xs text-on-surface-variant">
              Idioma exibido na interface do painel.
            </p>
          </div>
        </div>
        <select
          disabled
          className="w-full cursor-not-allowed rounded-xl bg-surface-container-high px-3 py-2.5 text-sm text-on-surface opacity-60 focus:outline-none focus:ring-2 focus:ring-primary sm:w-auto sm:max-w-[12rem] sm:shrink-0 sm:py-2"
        >
          <option>Português (BR)</option>
          <option>English</option>
        </select>
      </div>

      {/* Fuso horário */}
      <div className="flex flex-col gap-3 border-t border-outline-variant/30 px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6 sm:border-t-0 sm:px-6 sm:pb-0 sm:py-0">
        <div className="flex min-w-0 items-start gap-3">
          <Clock4 className="mt-0.5 h-4 w-4 shrink-0 text-on-surface-variant" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-on-surface">Fuso horário</p>
            <p className="mt-0.5 text-xs text-on-surface-variant">
              Usado para exibição de datas e horários de agendamentos.
            </p>
          </div>
        </div>
        <select
          disabled
          className="w-full cursor-not-allowed rounded-xl bg-surface-container-high px-3 py-2.5 text-sm text-on-surface opacity-60 focus:outline-none focus:ring-2 focus:ring-primary sm:w-auto sm:max-w-[14rem] sm:shrink-0 sm:py-2"
        >
          <option>America/Sao_Paulo (UTC-3)</option>
          <option>America/Manaus (UTC-4)</option>
          <option>America/Belem (UTC-3)</option>
        </select>
      </div>

      {/* Footer note */}
      <div className="bg-surface-container-low/60 px-4 py-3 dark:bg-surface-container-low/60 sm:px-6 sm:py-4">
        <p className="text-xs text-outline">
          Mais opções de configuração serão disponibilizadas em breve.
        </p>
      </div>
    </div>
  )
}
