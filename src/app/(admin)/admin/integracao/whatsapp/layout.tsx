import { MessageCircle } from 'lucide-react'
import { WhatsAppIntegrationSubNav } from '@/app/(admin)/admin/integracao/WhatsAppIntegrationSubNav'

export default function AdminWhatsAppIntegracaoLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#25D366]/25 to-[#25D366]/5 ring-1 ring-[#25D366]/25">
            <MessageCircle className="h-5 w-5 text-[#128C7E]" />
          </span>
          <div>
            <h2 className="text-lg font-bold text-on-surface sm:text-xl">WhatsApp</h2>
            <p className="text-xs text-on-surface-variant sm:text-sm">
              Evolution API — envio nativo de agendamentos
            </p>
          </div>
        </div>
      </div>

      <WhatsAppIntegrationSubNav />

      <div className="min-w-0">{children}</div>
    </section>
  )
}
