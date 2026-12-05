'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { MessageSquareText, Plug, ScrollText, Server } from 'lucide-react'

const tabs = [
  {
    href: '/admin/integracao/whatsapp/servidor',
    label: 'Servidor',
    icon: Server,
    description: 'URL, API key e instância oficial',
  },
  {
    href: '/admin/integracao/whatsapp/conexao',
    label: 'Conexão',
    icon: Plug,
    description: 'Instância oficial e pareamento',
  },
  {
    href: '/admin/integracao/whatsapp/textos',
    label: 'Textos',
    icon: MessageSquareText,
    description: 'Globais KLIEEN e do cliente',
  },
  {
    href: '/admin/integracao/whatsapp/logs',
    label: 'Log de envios',
    icon: ScrollText,
    description: 'Histórico e erros',
  },
] as const

export function WhatsAppIntegrationSubNav() {
  const pathname = usePathname()

  return (
    <nav
      className="flex flex-col gap-2 sm:flex-row sm:flex-wrap"
      aria-label="Seções do WhatsApp"
    >
      {tabs.map(({ href, label, icon: Icon, description }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`)
        return (
          <Link
            key={href}
            href={href}
            className={[
              'flex min-w-[10rem] flex-1 cursor-pointer flex-col rounded-2xl border px-4 py-3 transition sm:max-w-[14rem]',
              active
                ? 'border-[#25D366]/40 bg-[#25D366]/10 shadow-sm ring-1 ring-[#25D366]/20'
                : 'border-outline-variant/30 bg-surface-container-lowest hover:border-primary/25 hover:bg-surface-container-low',
            ].join(' ')}
          >
            <span className="flex items-center gap-2 text-sm font-semibold text-on-surface">
              <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#128C7E]' : 'text-outline'}`} />
              {label}
            </span>
            <span className="mt-1 text-[11px] leading-snug text-on-surface-variant">{description}</span>
          </Link>
        )
      })}
    </nav>
  )
}
