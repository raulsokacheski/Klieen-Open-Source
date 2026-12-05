import Link from 'next/link'
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  MapPin,
  Sparkles,
  Star,
  Users,
  MessageCircle,
} from 'lucide-react'
import { formatPlanPrice, formatPlanPriceLabel, isCustomPricingPlan, PLAN_CATALOG } from '@/lib/plans/catalog'
import { getPlanMarketingContent, getPublicPlanMarketingContentList, getUpgradeContextMessage } from '@/lib/plans/plan-marketing'
import { getMarketingCommunityAnchorProps } from '@/lib/marketing-links'
import { PlanExpirationBanner } from '@/components/plans/PlanExpirationBanner'
import { PlanComparisonTable } from '@/components/plans/PlanComparisonTable'
import { PlanCheckoutButton } from '@/components/plans/PlanCheckoutButton'
import { PlanCheckoutErrorBanner } from '@/components/plans/PlanCheckoutErrorBanner'
import { isPlanAvailableForCheckout } from '@/lib/billing/asaas/constants'
import type { PlanExpirationNotice, PlanSlug } from '@/lib/plans/types'

type Props = {
  currentPlanSlug?: PlanSlug | null
  expiresAt?: string | null
  expirationNotice?: PlanExpirationNotice | null
  motivo?: string | null
  businessName?: string | null
  businessId?: string | null
  checkoutError?: string | null
}

type PlanWithMarketing = ReturnType<typeof getPublicPlanMarketingContentList>[number]

const FAQ_ITEMS = [
  {
    q: 'Como funciona a cobrança?',
    a: 'O plano Grátis não exige cartão. Para assinar Pro, Clínica ou Apoiador, clique em Assinar na página de planos — você vai ao checkout seguro (PIX ou cartão), com cobrança mensal e sem fidelidade.',
  },
  {
    q: 'Posso trocar de plano depois?',
    a: 'Sim, você pode subir ou descer de plano. Nada do que já foi criado é apagado — recursos acima do limite do novo plano apenas ficam em modo somente leitura até você ajustar.',
  },
  {
    q: 'O que acontece quando o plano expira?',
    a: 'Seus dados continuam salvos. Recursos dos planos pagos (ficha clínica, WhatsApp automático, relatórios) ficam pausados até a renovação; sua agenda e o link público seguem funcionando.',
  },
  {
    q: 'Preciso de cartão para começar?',
    a: 'Não. Você cria sua conta e usa o plano Grátis sem cartão e sem compromisso. O pagamento só entra na conversa se você quiser um plano pago.',
  },
  {
    q: 'O que é o plano Enterprise?',
    a: 'É um plano sob medida para operações com necessidades específicas — limites, integrações ou condições comerciais definidos em conversa com a equipe KLIEEN. Não há valor fixo na página; entramos em contato para montar a proposta.',
  },
  {
    q: 'O que muda no plano Apoiador?',
    a: 'O Apoiador é voltado ao acesso ao grupo Dev: você conversa diretamente com quem desenvolve o KLIEEN para sugerir melhorias e influenciar o roadmap. Inclui todos os recursos Pro, com até 20 profissionais e 20 unidades por negócio.',
  },
] as const

function formatLimit(value: number | null): string {
  return value === null ? '∞' : String(value)
}

function PlanLimitStats({ plan, highlighted = false }: { plan: PlanWithMarketing; highlighted?: boolean }) {
  const stats = [
    { icon: Users, label: 'Profissionais', value: plan.limits.max_professionals },
    { icon: ClipboardList, label: 'Secretariado', value: plan.limits.max_secretaries },
    { icon: MapPin, label: 'Unidades', value: plan.limits.max_locations },
  ]
  return (
    <div
      className={[
        'flex flex-col gap-2 rounded-xl border p-3',
        highlighted
          ? 'border-primary/15 bg-white/60 dark:bg-surface-container-lowest/80'
          : 'border-outline-variant/30 bg-surface-container-low/50',
      ].join(' ')}
    >
      {stats.map(({ icon: Icon, label, value }) => (
        <div key={label} className="flex items-center justify-between gap-3">
          <span className="inline-flex min-w-0 items-center gap-1.5 text-[11px] font-medium text-on-surface-variant">
            <Icon className="h-3.5 w-3.5 shrink-0 text-primary/70" aria-hidden />
            <span className="truncate">{label}</span>
          </span>
          <span
            className="shrink-0 text-sm font-bold tabular-nums text-on-surface"
            title={value === null ? 'Ilimitado' : undefined}
          >
            {formatLimit(value)}
          </span>
        </div>
      ))}
    </div>
  )
}

function PlanCard({
  plan,
  isCurrent,
  businessId,
}: {
  plan: PlanWithMarketing
  isCurrent: boolean
  businessId?: string | null
}) {
  const isPro = plan.slug === 'pro'
  const community = getMarketingCommunityAnchorProps()

  return (
    <article
      className={[
        'relative flex flex-col rounded-2xl p-5 sm:p-6 transition-shadow',
        isPro
          ? 'border border-primary/20 bg-gradient-to-b from-primary/[0.08] via-primary/[0.04] to-surface-container-lowest shadow-md ring-1 ring-primary/10 xl:-translate-y-1'
          : 'border border-outline-variant/40 bg-surface-container-lowest',
        isCurrent && !isPro ? 'ring-1 ring-primary/40' : '',
        isCurrent && isPro ? 'ring-2 ring-primary/30' : '',
      ].join(' ')}
    >
      {isPro ? (
        <span className="absolute -top-3 left-5 inline-flex items-center gap-1 rounded-full gradient-primary px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-on-primary shadow-sm">
          <Star className="h-3 w-3 fill-on-primary" />
          Recomendado
        </span>
      ) : null}

      <div className="flex items-center justify-between gap-2">
        <h3 className="text-lg font-bold text-on-surface">{plan.name}</h3>
        {isCurrent ? (
          <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary">
            Seu plano
          </span>
        ) : null}
      </div>

      <p className="mt-2 flex items-baseline gap-1">
        <span
          className={[
            'text-3xl font-black tracking-tight',
            isPro ? 'text-primary' : 'text-on-surface',
          ].join(' ')}
        >
          {formatPlanPrice(plan.priceCents)}
        </span>
        <span className="text-sm font-medium text-outline">/mês</span>
      </p>

      <p className="mt-3 text-sm leading-relaxed text-on-surface-variant">{plan.tagline}</p>

      <div className="mt-4">
        <PlanLimitStats plan={plan} highlighted={isPro} />
      </div>

      {isPro ? (
        <p className="mt-5 text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">
          Inclui:
        </p>
      ) : null}

      <ul className={[isPro ? 'mt-2' : 'mt-5', 'flex-1 space-y-2.5'].join(' ')}>
        {plan.highlights.map((item) => (
          <li key={item} className="flex items-start gap-2 text-sm text-on-surface-variant">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span>{item}</span>
          </li>
        ))}
      </ul>

      <p className="mt-5 border-t border-outline-variant/30 pt-4 text-xs leading-relaxed text-outline">
        <span className="font-semibold text-on-surface-variant">Ideal para: </span>
        {plan.idealFor}
      </p>

      {isCurrent ? (
        <span className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2.5 text-sm font-bold text-primary">
          <Check className="h-4 w-4" />
          Plano atual
        </span>
      ) : businessId && isPlanAvailableForCheckout(plan.slug) ? (
        <div className="mt-5">
          <PlanCheckoutButton
            businessId={businessId}
            planSlug={plan.slug}
            className={[
              'inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold disabled:opacity-60',
              isPro
                ? 'gradient-primary text-on-primary transition hover:brightness-105'
                : 'border border-outline-variant/50 bg-surface-container text-on-surface transition hover:bg-surface-container-high',
            ].join(' ')}
          />
          <p className="mt-2 text-center text-[11px] text-outline">
            PIX ou cartão · mensal · sem fidelidade
          </p>
        </div>
      ) : (
        <a
          {...community}
          className={[
            'mt-5 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition',
            isPro
              ? 'gradient-primary text-on-primary hover:brightness-105 py-3'
              : 'border border-outline-variant/50 bg-surface-container text-on-surface hover:bg-surface-container-high',
          ].join(' ')}
        >
          {isPro ? 'Quero o Pro' : 'Entrar na lista'}
          <ArrowRight className="h-4 w-4" />
        </a>
      )}
    </article>
  )
}

function SupporterCard({
  plan,
  isCurrent,
  businessId,
}: {
  plan: PlanWithMarketing
  isCurrent: boolean
  businessId?: string | null
}) {
  const community = getMarketingCommunityAnchorProps()

  return (
    <article className="relative overflow-hidden rounded-2xl border border-primary/25 bg-primary/[0.04] p-6 sm:p-8">
      <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-primary/[0.08] blur-3xl" />
      <div className="relative grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-primary/30 bg-primary/10">
              <Sparkles className="h-4 w-4 text-primary" />
            </span>
            <h3 className="text-xl font-bold text-on-surface">{plan.name}</h3>
            <span className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-primary">
              Grupo Dev
            </span>
            {isCurrent ? (
              <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-primary">
                Seu plano
              </span>
            ) : null}
          </div>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-on-surface-variant">{plan.tagline}</p>
          <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
            {plan.highlights.map((item) => (
              <li key={item} className="flex items-start gap-2 text-sm text-on-surface-variant">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col items-start gap-4 rounded-2xl border border-outline-variant/30 bg-surface-container-lowest/70 p-5 lg:items-center lg:text-center">
          <p className="flex items-baseline gap-1">
            <span className="text-3xl font-black tracking-tight text-on-surface">
              {formatPlanPrice(plan.priceCents)}
            </span>
            <span className="text-sm font-medium text-outline">/mês</span>
          </p>
          <p className="text-xs leading-relaxed text-outline">{plan.idealFor}</p>
          {isCurrent ? (
            <span className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2.5 text-sm font-bold text-primary">
              <Check className="h-4 w-4" />
              Plano atual
            </span>
          ) : businessId ? (
            <PlanCheckoutButton
              businessId={businessId}
              planSlug="apoiador"
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl gradient-primary px-5 py-2.5 text-sm font-bold text-on-primary transition hover:brightness-105 disabled:opacity-60"
            />
          ) : (
            <a
              {...community}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl gradient-primary px-5 py-2.5 text-sm font-bold text-on-primary transition hover:brightness-105"
            >
              Quero apoiar o Dev
              <ArrowRight className="h-4 w-4" />
            </a>
          )}
        </div>
      </div>
    </article>
  )
}

function EnterpriseCard({ plan, isCurrent }: { plan: PlanWithMarketing; isCurrent: boolean }) {
  const community = getMarketingCommunityAnchorProps()

  return (
    <article className="relative overflow-hidden rounded-2xl border border-secondary/30 bg-secondary/[0.04] p-6 sm:p-8">
      <div className="pointer-events-none absolute -left-10 -bottom-10 h-44 w-44 rounded-full bg-secondary/[0.08] blur-3xl" />
      <div className="relative grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-secondary/30 bg-secondary/10">
              <MessageCircle className="h-4 w-4 text-secondary" />
            </span>
            <h3 className="text-xl font-bold text-on-surface">{plan.name}</h3>
            <span className="rounded-full border border-secondary/30 bg-secondary/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-secondary">
              Sob medida
            </span>
            {isCurrent ? (
              <span className="rounded-full bg-secondary/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-secondary">
                Seu plano
              </span>
            ) : null}
          </div>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-on-surface-variant">{plan.tagline}</p>
          <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
            {plan.highlights.map((item) => (
              <li key={item} className="flex items-start gap-2 text-sm text-on-surface-variant">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col items-start gap-4 rounded-2xl border border-outline-variant/30 bg-surface-container-lowest/70 p-5 lg:items-center lg:text-center">
          <p className="text-3xl font-black tracking-tight text-on-surface">Sob consulta</p>
          <p className="text-xs leading-relaxed text-outline">{plan.idealFor}</p>
          {isCurrent ? (
            <span className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-secondary/30 bg-secondary/5 px-4 py-2.5 text-sm font-bold text-secondary">
              <Check className="h-4 w-4" />
              Plano atual
            </span>
          ) : (
            <a
              {...community}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-secondary px-5 py-2.5 text-sm font-bold text-on-secondary transition hover:brightness-105"
            >
              Falar com a equipe
              <ArrowRight className="h-4 w-4" />
            </a>
          )}
        </div>
      </div>
    </article>
  )
}

export function PlansPageContent({
  currentPlanSlug = null,
  expiresAt = null,
  expirationNotice = null,
  motivo = null,
  businessName = null,
  businessId = null,
  checkoutError = null,
}: Props) {
  const plans = getPublicPlanMarketingContentList()
  const specialSlugs = new Set<PlanSlug>(['apoiador', 'enterprise'])
  const operationalPlans = plans.filter((p) => !specialSlugs.has(p.slug))
  const supporterPlan = plans.find((p) => p.slug === 'apoiador')
  const enterprisePlan = plans.find((p) => p.slug === 'enterprise')
  const upgradeContext = getUpgradeContextMessage(motivo)
  const currentPlan = currentPlanSlug
    ? plans.find((p) => p.slug === currentPlanSlug) ?? {
        ...PLAN_CATALOG[currentPlanSlug],
        ...getPlanMarketingContent(currentPlanSlug),
      }
    : null
  const community = getMarketingCommunityAnchorProps()

  return (
    <div className="space-y-12 sm:space-y-16">
      {checkoutError ? <PlanCheckoutErrorBanner error={checkoutError} /> : null}
      {/* ── Hero ── */}
      <section className="relative overflow-hidden text-center">
        <div className="pointer-events-none absolute inset-x-0 -top-16 flex justify-center">
          <div className="h-72 w-72 rounded-full bg-primary/[0.07] blur-[110px]" />
        </div>
        <div className="relative">
          <span className="mb-5 inline-flex items-center gap-2 rounded-full border border-outline-variant/60 bg-surface-container-low px-3.5 py-1.5 text-[11px] font-semibold text-on-surface-variant sm:text-xs">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            Comece grátis · sem cartão de crédito
          </span>
          <h1 className="text-3xl font-black tracking-tight text-balance text-on-surface sm:text-4xl md:text-5xl">
            Escolha o plano
            <br />
            do seu consultório
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-pretty text-on-surface-variant sm:text-lg">
            Cada negócio tem assinatura própria — crie quantos consultórios quiser e pague só onde
            precisa de recursos avançados. Comece no Grátis e evolua conforme a operação cresce.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-medium text-on-surface-variant">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-primary" />
              Sem cartão para começar
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-primary" />
              Troque de plano quando quiser
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-primary" />
              Seus dados não são apagados
            </span>
          </div>
        </div>
      </section>

      {/* ── Banner contextual vindo do fluxo de upgrade ── */}
      {upgradeContext ? (
        <div
          className="rounded-2xl border border-primary/25 bg-primary/5 px-5 py-4 text-center sm:text-left"
          role="status"
        >
          <p className="text-sm font-bold text-on-surface">{upgradeContext.title}</p>
          <p className="mt-1 text-sm text-on-surface-variant">{upgradeContext.description}</p>
        </div>
      ) : null}

      {/* ── Plano atual ── */}
      {currentPlan ? (
        <section className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-5 sm:p-6">
          {expirationNotice ? <PlanExpirationBanner notice={expirationNotice} /> : null}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-outline">
                Plano deste negócio
              </p>
              {businessName ? (
                <p className="mt-0.5 text-sm font-medium text-on-surface-variant">{businessName}</p>
              ) : null}
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-on-surface">{currentPlan.name}</h2>
                <span className="rounded-full border border-green-200 bg-green-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-green-700 dark:border-green-700 dark:bg-green-900/30 dark:text-green-400">
                  Ativo
                </span>
                {currentPlan.slug === 'pro' ? (
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-primary">
                    <Star className="h-3 w-3 fill-primary" />
                    Recomendado
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-sm text-on-surface-variant">{currentPlan.tagline}</p>
              {expiresAt ? (
                <p className="mt-2 text-xs text-outline">
                  Válido até{' '}
                  {new Date(expiresAt).toLocaleDateString('pt-BR', {
                    day: '2-digit',
                    month: 'long',
                    year: 'numeric',
                  })}
                </p>
              ) : null}
            </div>
            <p className="shrink-0 text-2xl font-bold text-primary">
              {formatPlanPriceLabel(currentPlan.slug, currentPlan.priceCents)}
              {!isCustomPricingPlan(currentPlan.slug) ? (
                <span className="text-sm font-normal text-outline">/mês</span>
              ) : null}
            </p>
          </div>
          {currentPlan.slug === 'gratis' && businessId ? (
            <p className="mt-4 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-on-surface-variant">
              Para assinar, escolha um plano pago abaixo e clique em{' '}
              <span className="font-semibold text-on-surface">Assinar</span>. Você conclui o pagamento
              (PIX ou cartão) no checkout KLIEEN, sem sair do site.
            </p>
          ) : null}
        </section>
      ) : null}

      {/* ── Cards de planos ── */}
      <section aria-label="Planos disponíveis" className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {operationalPlans.map((plan) => (
            <PlanCard
              key={plan.slug}
              plan={plan}
              isCurrent={plan.slug === currentPlanSlug}
              businessId={businessId}
            />
          ))}
        </div>
        {supporterPlan ? (
          <SupporterCard
            plan={supporterPlan}
            isCurrent={supporterPlan.slug === currentPlanSlug}
            businessId={businessId}
          />
        ) : null}
        {enterprisePlan ? (
          <EnterpriseCard plan={enterprisePlan} isCurrent={enterprisePlan.slug === currentPlanSlug} />
        ) : null}
      </section>

      {/* ── Comparativo completo ── */}
      <section id="comparativo" className="scroll-mt-24">
        <div className="mb-6 text-center">
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-primary">
            Comparativo
          </p>
          <h2 className="text-2xl font-black tracking-tight text-balance text-on-surface sm:text-3xl">
            Recurso a recurso, lado a lado
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-on-surface-variant">
            Tudo que entra em cada plano. Role na horizontal no celular para ver todas as colunas.
          </p>
        </div>
        <PlanComparisonTable currentPlanSlug={currentPlanSlug} />
      </section>

      {/* ── FAQ ── */}
      <section>
        <div className="mb-6 text-center">
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-primary">Dúvidas</p>
          <h2 className="text-2xl font-black tracking-tight text-balance text-on-surface sm:text-3xl">
            Perguntas frequentes
          </h2>
        </div>
        <div className="mx-auto max-w-3xl divide-y divide-outline-variant/30 overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest">
          {FAQ_ITEMS.map((item) => (
            <details key={item.q} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-sm font-semibold text-on-surface marker:content-none [&::-webkit-details-marker]:hidden">
                {item.q}
                <ChevronDown className="h-4 w-4 shrink-0 text-outline transition-transform group-open:rotate-180" />
              </summary>
              <p className="px-5 pb-4 text-sm leading-relaxed text-on-surface-variant">{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* ── CTA final ── */}
      <section className="relative overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-low/50 px-5 py-10 text-center sm:px-8">
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center">
          <div className="h-40 w-80 rounded-full bg-primary/[0.06] blur-[90px]" />
        </div>
        <div className="relative">
          <h2 className="text-xl font-bold text-on-surface sm:text-2xl">
            Pronto para organizar seu consultório?
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-on-surface-variant">
            Crie sua conta grátis e comece hoje — sem cartão. Planos pagos: PIX ou cartão, cobrança mensal.
          </p>
          <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/register"
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl gradient-primary px-7 py-3.5 text-sm font-bold text-on-primary transition hover:brightness-105 sm:w-auto"
            >
              Criar conta grátis
              <ArrowRight className="h-4 w-4" />
            </Link>
            {businessId ? (
              <Link
                href="/planos"
                className="inline-flex w-full cursor-pointer items-center justify-center rounded-xl border border-outline-variant/40 bg-surface-container px-7 py-3.5 text-sm font-bold text-on-surface transition hover:bg-surface-container-high sm:w-auto"
              >
                Ver planos pagos
              </Link>
            ) : (
              <a
                {...community}
                className="inline-flex w-full cursor-pointer items-center justify-center rounded-xl border border-outline-variant/40 bg-surface-container px-7 py-3.5 text-sm font-bold text-on-surface transition hover:bg-surface-container-high sm:w-auto"
              >
                Fale com a gente
              </a>
            )}
          </div>
          <p className="mt-5 text-xs text-outline">
            {businessId
              ? 'Assine Pro, Clínica ou Apoiador direto pela página de planos.'
              : 'Valores mensais. Enterprise sob consulta com a equipe.'}
          </p>
        </div>
      </section>
    </div>
  )
}
