import Link from 'next/link'
import { MessageSquare, Sparkles } from 'lucide-react'

const integrations = [
  {
    href: '/admin/integracao/whatsapp/servidor',
    label: 'WhatsApp',
    description: 'Evolution API, conexão oficial, templates e logs de envio.',
    icon: MessageSquare,
    accent: 'text-[#128C7E]',
    ring: 'hover:border-[#25D366]/40 hover:bg-[#25D366]/5',
  },
  {
    href: '/admin/integracao/ia',
    label: 'Inteligência artificial',
    description: 'OpenAI para análise de logs de segurança e monitoramento.',
    icon: Sparkles,
    accent: 'text-primary',
    ring: 'hover:border-primary/40 hover:bg-primary/5',
  },
] as const

export default function AdminIntegracaoHubPage() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {integrations.map(({ href, label, description, icon: Icon, accent, ring }) => (
        <Link
          key={href}
          href={href}
          className={[
            'flex cursor-pointer flex-col rounded-2xl border border-outline-variant/30 bg-surface-container-low p-5 transition',
            ring,
          ].join(' ')}
        >
          <span className={`mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-surface-container ${accent}`}>
            <Icon className="h-5 w-5" />
          </span>
          <span className="text-base font-semibold text-on-surface">{label}</span>
          <span className="mt-1 text-sm leading-relaxed text-on-surface-variant">{description}</span>
        </Link>
      ))}
    </div>
  )
}
