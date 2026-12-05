import { redirect } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/db-client/server'
import { FileText, Scale, Shield } from 'lucide-react'
import { getMyDataConsents } from '@/lib/actions/privacy'
import { PrivacyClient } from './PrivacyClient'

export const metadata = { title: 'Configurações — Privacidade' }

export default async function PrivacidadePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const consents = await getMyDataConsents()

  return (
    <div>
      <div className="bg-surface-container-lowest dark:bg-surface-container-lowest rounded-2xl shadow-ambient px-6 py-5 flex items-center gap-3 mb-6">
        <span className="flex items-center justify-center w-9 h-9 rounded-xl bg-primary-fixed/20 text-primary shrink-0">
          <Shield className="w-5 h-5" />
        </span>
        <div>
          <h2 className="text-base font-bold text-on-surface">Privacidade e dados</h2>
          <p className="text-xs text-on-surface-variant">
            Gerencie quais estabelecimentos têm acesso aos seus dados pessoais nos agendamentos.
          </p>
        </div>
      </div>

      <div className="space-y-6">
        <PrivacyClient consents={consents} />

        <section className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest px-5 py-5 shadow-ambient">
          <div className="flex flex-col gap-1">
            <h3 className="text-sm font-bold text-on-surface">Documentos legais</h3>
            <p className="text-xs leading-relaxed text-on-surface-variant">
              Consulte os documentos que explicam como o KLIEEN trata dados pessoais e quais regras regem o uso da plataforma.
            </p>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <Link
              href="/politica-de-privacidade"
              className="flex items-start gap-3 rounded-2xl border border-outline-variant/40 bg-surface-container-low px-4 py-4 transition-colors hover:border-primary/40 hover:bg-primary-fixed/10"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-fixed/20 text-primary">
                <FileText className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-on-surface">Política de Privacidade</span>
                <span className="mt-1 block text-xs leading-relaxed text-on-surface-variant">
                  Explica dados coletados, bases legais, compartilhamentos, retenção e direitos previstos na LGPD.
                </span>
              </span>
            </Link>

            <Link
              href="/termos-de-uso"
              className="flex items-start gap-3 rounded-2xl border border-outline-variant/40 bg-surface-container-low px-4 py-4 transition-colors hover:border-primary/40 hover:bg-primary-fixed/10"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-fixed/20 text-primary">
                <Scale className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-on-surface">Termos de Uso</span>
                <span className="mt-1 block text-xs leading-relaxed text-on-surface-variant">
                  Define condições de uso da plataforma por pacientes, profissionais e estabelecimentos.
                </span>
              </span>
            </Link>
          </div>
        </section>
      </div>
    </div>
  )
}
