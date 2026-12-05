import Link from 'next/link'
import { CalendarDays } from 'lucide-react'
import { KlieenCompanyFooter } from '@/components/legal/KlieenCompanyFooter'

interface Props {
  slug: string
}

export function AgendaFooter({ slug }: Props) {
  return (
    <footer className="mt-16 border-t border-outline-variant/40 bg-surface-container-lowest">
      <div className="mx-auto flex w-full max-w-5xl flex-col items-center gap-6 px-4 py-10 sm:px-6">
        <Link
          href={`/${slug}/schedule`}
          className="inline-flex items-center gap-2 rounded-2xl gradient-primary px-6 py-3 text-sm font-bold text-on-primary shadow-ambient transition hover:brightness-110"
        >
          <CalendarDays className="h-4 w-4" />
          Agendar agora
        </Link>

        <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-between sm:gap-6 sm:self-stretch">
          <div className="text-center sm:text-left">
            <p className="text-lg font-black tracking-tight text-primary">KLIEEN</p>
            <p className="text-xs text-on-surface-variant">Agendamento online por KLIEEN</p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5">
            <Link
              href="/termos-de-uso"
              className="text-xs font-medium text-outline transition-colors hover:text-primary"
            >
              Termos de Uso
            </Link>
            <span className="text-xs text-outline-variant">·</span>
            <Link
              href="/politica-de-privacidade"
              className="text-xs font-medium text-outline transition-colors hover:text-primary"
            >
              Política de Privacidade
            </Link>
            <span className="text-xs text-outline-variant">·</span>
            <Link
              href="/politica-de-cookies"
              className="text-xs font-medium text-outline transition-colors hover:text-primary"
            >
              Política de Cookies
            </Link>
          </div>
        </div>

        <KlieenCompanyFooter
          className="text-center"
          showCopyright
          variant="compact"
          developerClassName="text-[10px] text-outline/80"
        />
      </div>
    </footer>
  )
}
