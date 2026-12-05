import { Settings } from 'lucide-react'
import { SettingsSidebar } from './SettingsSidebar'

export const metadata = { title: 'Configurações — KLIEEN' }

export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="mx-auto max-w-5xl">
      {/* Page header */}
      <div className="mb-4 sm:mb-8">
        <h1 className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight text-on-surface sm:gap-3 sm:text-2xl">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl gradient-primary sm:h-9 sm:w-9">
            <Settings className="h-4 w-4 text-on-primary sm:h-5 sm:w-5" />
          </div>
          Configurações
        </h1>
        <p className="mt-1 text-xs font-medium text-on-surface-variant sm:mt-1.5 sm:text-sm">
          Gerencie as preferências e dados da sua conta.
        </p>
      </div>

      {/* Two-column layout: sidebar + content */}
      <div className="md:flex md:flex-row md:items-start md:gap-6">
        <SettingsSidebar />

        <div className="w-full min-w-0 flex-1 md:flex-1">
          {children}
        </div>
      </div>
    </div>
  )
}
