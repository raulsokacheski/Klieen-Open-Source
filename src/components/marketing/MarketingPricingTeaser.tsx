import Link from 'next/link'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { formatPlanPrice } from '@/lib/plans/catalog'

const TEASER_TIERS = [
  {
    name: 'Grátis',
    price: formatPlanPrice(0),
    desc: 'Agenda, link público e agendamentos online — ideal para começar solo.',
  },
  {
    name: 'Pro',
    price: formatPlanPrice(5990),
    desc: 'Prontuário, WhatsApp, landing personalizada e relatórios — recomendado.',
  },
] as const

export function MarketingPricingTeaser() {
  return (
    <section id="planos" className="border-t border-outline-variant/40 px-4 py-16 sm:px-6 sm:py-24">
      <div className="mx-auto max-w-7xl">
        <div className="mb-10 text-center">
          <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-primary">Planos</p>
          <h2 className="text-3xl font-black tracking-tight text-balance text-on-surface sm:text-4xl md:text-5xl">
            Do solo à clínica,
            <br />
            no ritmo do seu consultório
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-on-surface-variant">
            Comece no Grátis e evolua conforme a operação cresce — prontuário, WhatsApp, landing
            personalizada e escala para equipes maiores.
          </p>
        </div>

        <div className="mx-auto grid max-w-3xl gap-4 md:grid-cols-2">
          {TEASER_TIERS.map((tier) => (
            <div
              key={tier.name}
              className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-5 text-center sm:p-6"
            >
              <p className="text-sm font-bold text-on-surface">{tier.name}</p>
              <p className="mt-1 text-lg font-black text-primary">
                {tier.price}
                <span className="text-xs font-normal text-outline">/mês</span>
              </p>
              <p className="mt-3 text-sm leading-relaxed text-on-surface-variant">{tier.desc}</p>
            </div>
          ))}
        </div>

        <ul className="mx-auto mt-8 flex max-w-xl flex-col gap-2 sm:items-center">
          {[
            'Planos: Grátis, Pro, Clínica e Apoiador',
            'Compare limites, recursos e vantagens de cada tier',
            'Comece grátis e faça upgrade quando precisar — sem cartão para começar',
          ].map((item) => (
            <li key={item} className="flex items-start gap-2 text-sm text-on-surface-variant">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              {item}
            </li>
          ))}
        </ul>

        <div className="mt-10 flex justify-center">
          <Link
            href="/planos"
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl gradient-primary px-8 py-4 text-sm font-bold text-on-primary transition hover:brightness-105 sm:w-auto"
          >
            Ver todos os planos
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  )
}
