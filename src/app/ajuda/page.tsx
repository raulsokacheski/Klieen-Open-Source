import Link from 'next/link'
import { CalendarDays, ChevronRight, HelpCircle } from 'lucide-react'
import type { Metadata } from 'next'
import { NavActions } from '@/components/NavActions'
import { createClient } from '@/lib/db-client/server'
import { getPublishedArticles } from '@/lib/actions/help-articles'
import { KLIEEN_COMPANY } from '@/lib/company/klieen-company'
import { HelpSearchClient } from './HelpSearchClient'

export const metadata: Metadata = {
  title: 'Central de Ajuda — KLIEEN',
  description: 'Encontre respostas para suas dúvidas sobre o KLIEEN.',
}

export default async function AjudaPage() {
  const supabase = await createClient()
  const [
    { data: { user } },
    articles,
  ] = await Promise.all([
    supabase.auth.getUser(),
    getPublishedArticles(),
  ])

  const navUser = user
    ? {
        email: user.email ?? '',
        name: user.user_metadata?.full_name ?? user.email?.split('@')[0] ?? 'Profissional',
      }
    : null

  return (
    <div className="h-full overflow-y-auto bg-background text-foreground">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-outline-variant/40 bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-20 w-full max-w-7xl items-center justify-between px-6">
          <Link href="/" className="flex items-center gap-3 cursor-pointer">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-on-primary">
              <CalendarDays className="h-5 w-5" />
            </div>
            <span className="text-xl font-extrabold tracking-tight">KLIEEN</span>
          </Link>

          <NavActions user={navUser} />
        </div>
      </header>

      {/* Hero */}
      <section className="border-b border-outline-variant/40 bg-surface-container-low py-16">
        <div className="mx-auto max-w-3xl px-6 text-center">
          <div className="mb-4 inline-flex items-center justify-center rounded-full bg-primary/10 p-3">
            <HelpCircle className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">Central de Ajuda</h1>
          <p className="mt-4 text-lg text-on-surface-variant">
            Encontre respostas rápidas, tutoriais e tudo que você precisa para usar o KLIEEN.
          </p>
        </div>
      </section>

      {/* Articles + Search */}
      <section className="mx-auto max-w-5xl px-6 py-16">
        <HelpSearchClient articles={articles} />
      </section>

      {/* Contact CTA */}
      <section className="border-t border-outline-variant/40 bg-surface-container-low py-16">
        <div className="mx-auto max-w-xl px-6 text-center">
          <h2 className="text-xl font-bold">Não encontrou o que procurava?</h2>
          <p className="mt-2 text-on-surface-variant">
            {KLIEEN_COMPANY.supportEmail
              ? 'Quem hospeda esta instância responde pelo suporte.'
              : 'O contato de suporte aparece aqui quando LEGAL_SUPPORT_EMAIL está configurado.'}
          </p>
          {KLIEEN_COMPANY.supportEmail ? (
            <Link
              href={`mailto:${KLIEEN_COMPANY.supportEmail}`}
              className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90"
            >
              Falar com o suporte
              <ChevronRight className="h-4 w-4" />
            </Link>
          ) : null}
        </div>
      </section>
    </div>
  )
}

