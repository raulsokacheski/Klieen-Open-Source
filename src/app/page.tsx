import Link from 'next/link'
import { redirect } from 'next/navigation'
import {
  ArrowRight,
  BarChart3,
  Bell,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Globe,
  Link2,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react'
import { isPostgresAuthEnabled } from '@/lib/auth/postgres-auth'
import { getServerUser } from '@/lib/auth/server-user'
import { LandingTopbarActions } from '@/components/LandingTopbarActions'
import { MarketingMobileNavLayer, MarketingMobileNavTrigger } from '@/components/MarketingHeaderMobileMenu'
import { MarketingPricingTeaser } from '@/components/marketing/MarketingPricingTeaser'
import { KlieenLogo } from '@/components/brand/KlieenLogo'
import { KlieenCompanyFooter } from '@/components/legal/KlieenCompanyFooter'
import { getMarketingCommunityAnchorProps } from '@/lib/marketing-links'

export default async function LandingPage() {
  if (isPostgresAuthEnabled()) {
    const localUser = await getServerUser()
    if (localUser) {
      redirect(localUser.user_metadata?.is_business_account ? '/p/dashboard/home' : '/home')
    }
  }

  return (
    <div className="h-[100dvh] min-h-[100dvh] w-full min-w-0 overflow-x-hidden overflow-y-auto overscroll-y-contain bg-background text-foreground [-webkit-overflow-scrolling:touch]">
      <MarketingMobileNavLayer showLoginLink />
      {/* ── NAV ── */}
      <header className="sticky top-0 z-50 border-b border-outline-variant/40 glass-nav pt-[env(safe-area-inset-top,0px)]">
        <div className="mx-auto flex h-14 min-h-14 w-full max-w-7xl items-center justify-between gap-2 px-4 sm:h-16 sm:gap-3 sm:px-6">
          <Link href="/" className="flex min-w-0 cursor-pointer items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-outline-variant/30 bg-surface-container-low">
              <KlieenLogo variant="icon" className="h-7 w-7" priority />
            </div>
            <span className="text-base font-extrabold tracking-tight text-on-surface">KLIEEN</span>
          </Link>

          <nav className="hidden flex-1 justify-center gap-6 text-sm font-medium text-on-surface-variant md:flex">
            <a href="#features" className="transition-colors hover:text-on-surface">
              Produto
            </a>
            <a href="#para-quem" className="transition-colors hover:text-on-surface">
              Para quem é
            </a>
            <Link href="/planos" className="cursor-pointer transition-colors hover:text-on-surface">
              Planos
            </Link>
            <a href="#como-comecar" className="transition-colors hover:text-on-surface">
              Como começar
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <MarketingMobileNavTrigger />
            <LandingTopbarActions user={null} />
          </div>
        </div>
      </header>

      <main className="min-w-0">
        {/* ── HERO ── */}
        <section className="relative overflow-x-hidden px-4 pb-16 pt-14 text-center sm:px-6 sm:pb-24 sm:pt-20 md:pt-24">
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-[600px] w-[600px] rounded-full bg-primary/[0.06] blur-[120px]" />
          </div>
          <div className="pointer-events-none absolute left-1/4 top-0 h-64 w-64 rounded-full bg-primary-container/[0.04] blur-[80px]" />

          <div className="relative mx-auto max-w-4xl">
            <span className="mb-6 inline-flex max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-full border border-outline-variant/60 bg-surface-container-low px-3 py-1.5 text-center text-[11px] font-semibold leading-snug text-on-surface-variant sm:mb-8 sm:px-4 sm:text-xs">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
              Para consultórios e clínicas · Klieen by ConectaKS · código aberto
            </span>

            <h1 className="mb-5 text-4xl font-black leading-[1.08] tracking-tight text-balance text-on-surface sm:text-5xl md:text-7xl">
              Do agendamento ao atendimento,
              <br />
              <span className="text-primary">sua clínica num lugar só.</span>
            </h1>

            <p className="mx-auto mb-10 max-w-xl text-pretty text-base leading-relaxed text-on-surface-variant sm:text-lg">
              Agenda, prontuário, WhatsApp e financeiro num só painel — com página do consultório pronta para o
              paciente marcar online.
            </p>

            <div className="mb-16 flex w-full max-w-md flex-col items-stretch justify-center gap-3 sm:max-w-none sm:flex-row sm:items-center">
              <Link
                href="/register"
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl gradient-primary px-7 py-3.5 text-sm font-bold text-on-primary transition hover:brightness-105 sm:w-auto"
              >
                Criar conta grátis
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/planos"
                className="inline-flex w-full cursor-pointer items-center justify-center rounded-xl border border-outline-variant/40 bg-surface-container px-7 py-3.5 text-sm font-bold text-on-surface transition hover:bg-surface-container-high sm:w-auto"
              >
                Ver planos
              </Link>
            </div>

            <p className="mb-4 text-sm font-medium text-on-surface-variant">
              Desenvolvido com profissionais de saúde — solo, consultório e clínica.
            </p>
            <p className="text-xs text-outline">
              Grátis para começar · sem cartão de crédito.
            </p>
          </div>
        </section>

        {/* ── FEATURES BENTO ── */}
        <section id="features" className="border-t border-outline-variant/40 px-4 py-14 sm:px-6 sm:py-20">
          <div className="mx-auto max-w-7xl">
            <div className="mb-14 text-center">
              <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-primary">Recursos</p>
              <h2 className="text-3xl font-black tracking-tight text-balance text-on-surface sm:text-4xl md:text-5xl">
                O que entra na rotina
                <br />
                do consultório
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              <div className="flex min-h-[280px] flex-col justify-between rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-5 sm:p-8 lg:col-span-2">
                <div>
                  <div className="mb-4 flex flex-wrap items-center gap-3">
                    <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-primary/10">
                      <Globe className="h-5 w-5 text-primary" />
                    </div>
                    <span className="inline-flex rounded-full border border-primary/25 bg-primary/5 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-primary">
                      Diferencial · presença digital
                    </span>
                  </div>
                  <h3 className="mb-2 text-xl font-bold text-on-surface">
                    Seu site de visita — página pública do consultório
                  </h3>
                  <p className="max-w-xl text-sm leading-relaxed text-on-surface-variant">
                    Não é um botão solto de “agendar”. Você tem um endereço seu, com textos, serviços, unidades e
                    agendamento no mesmo fluxo — sem montar site em outra ferramenta. Escolha entre agenda simplificada
                    ou landing institucional com hero, galeria, vídeos e cores da clínica.
                  </p>
                  <p className="mt-3 max-w-xl text-sm leading-relaxed text-on-surface-variant">
                    Solo ou com equipe: o paciente abre seu link no celular, entende o que você oferece, escolhe horário
                    conforme sua disponibilidade e pode deixar avaliações na página.
                  </p>
                </div>
                <Link
                  href="/register"
                  className="mt-6 inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-primary transition-all hover:gap-3"
                >
                  Criar conta grátis <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              <div className="flex min-h-[280px] flex-col justify-between rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-5 sm:p-8">
                <div>
                  <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-primary/30 bg-primary/10">
                    <Bell className="h-5 w-5 text-primary" />
                  </div>
                  <h3 className="mb-2 text-xl font-bold text-on-surface">WhatsApp automático</h3>
                  <p className="text-sm leading-relaxed text-on-surface-variant">
                    Confirmações, lembretes e retornos pós-consulta — pela central KLIEEN ou com o seu próprio número.
                    Personalize os textos das mensagens e envie prévia da agenda do dia para reduzir faltas e ligações
                    de confirmação.
                  </p>
                </div>
              </div>

              <div className="flex min-h-[240px] flex-col justify-between rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-5 sm:p-8">
                <div>
                  <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-primary/30 bg-primary/10">
                    <Link2 className="h-5 w-5 text-primary" />
                  </div>
                  <h3 className="mb-2 text-xl font-bold text-on-surface">Links de campanha</h3>
                  <p className="text-sm leading-relaxed text-on-surface-variant">
                    Gere um link com serviço, profissional, unidade e data já selecionados — ideal para stories, bio do
                    Instagram e grupos de WhatsApp. O paciente abre e vai direto ao horário certo.
                  </p>
                </div>
              </div>

              <div className="flex min-h-[240px] flex-col justify-between rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-5 sm:p-8">
                <div>
                  <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-primary/30 bg-primary/10">
                    <ClipboardList className="h-5 w-5 text-primary" />
                  </div>
                  <h3 className="mb-2 text-xl font-bold text-on-surface">Prontuário customizável</h3>
                  <p className="text-sm leading-relaxed text-on-surface-variant">
                    Monte fichas com builder visual: arraste módulos de evolução clínica, anexos e formulários. Adapte
                    por especialidade e por profissional, do jeito do seu tipo de consulta.
                  </p>
                </div>
              </div>

              <div className="flex min-h-[240px] flex-col justify-between rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-5 sm:p-8">
                <div>
                  <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-primary/30 bg-primary/10">
                    <CalendarClock className="h-5 w-5 text-primary" />
                  </div>
                  <h3 className="mb-2 text-xl font-bold text-on-surface">Retornos e fidelização</h3>
                  <p className="text-sm leading-relaxed text-on-surface-variant">
                    Programe retornos na finalização da consulta, acompanhe pacientes atrasados e receba lembretes
                    automáticos — para manter o vínculo e reduzir consultas perdidas.
                  </p>
                </div>
              </div>

              <div className="flex min-h-[240px] flex-col justify-between rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-5 sm:p-8">
                <div>
                  <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-primary/30 bg-primary/10">
                    <Building2 className="h-5 w-5 text-primary" />
                  </div>
                  <h3 className="mb-2 text-xl font-bold text-on-surface">Equipe e vários negócios</h3>
                  <p className="text-sm leading-relaxed text-on-surface-variant">
                    Convide profissionais, gerencie a agenda e os atendimentos de toda a equipe com visão unificada da
                    operação — e mais de um consultório na mesma conta, cada um com suas unidades.
                  </p>
                </div>
              </div>

              <div className="flex min-h-[240px] flex-col justify-between rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-5 sm:p-8">
                <div>
                  <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-primary/30 bg-primary/10">
                    <Wallet className="h-5 w-5 text-primary" />
                  </div>
                  <h3 className="mb-2 text-xl font-bold text-on-surface">Financeiro e lançamentos</h3>
                  <p className="text-sm leading-relaxed text-on-surface-variant">
                    Registre o que foi cobrado por consulta, acompanhe ticket médio, formas de pagamento e o comparativo
                    do mês.
                  </p>
                </div>
              </div>

              <div className="flex min-h-[240px] flex-col justify-between rounded-2xl bg-primary p-5 sm:p-8">
                <div>
                  <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-on-primary/20 bg-on-primary/10">
                    <BarChart3 className="h-5 w-5 text-on-primary" />
                  </div>
                  <h3 className="mb-2 text-xl font-bold text-on-primary">Relatórios e indicadores</h3>
                  <p className="text-sm leading-relaxed text-on-primary/70">
                    Solicitações, atendimentos e indicadores do período — para você e para quem coordena a operação.
                  </p>
                </div>
              </div>

              <div className="flex min-h-[240px] flex-col justify-between rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-5 sm:p-8">
                <div>
                  <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-primary/30 bg-primary/10">
                    <KlieenLogo variant="icon" className="h-7 w-7" />
                  </div>
                  <h3 className="mb-2 text-xl font-bold text-on-surface">Agenda visual</h3>
                  <p className="text-sm leading-relaxed text-on-surface-variant">
                    Semana legível, com serviços, profissionais e horários da equipe no mesmo painel.
                  </p>
                </div>
              </div>

              <div className="flex min-h-[240px] flex-col justify-between rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-5 sm:p-8">
                <div>
                  <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-primary/30 bg-primary/10">
                    <ShieldCheck className="h-5 w-5 text-primary" />
                  </div>
                  <h3 className="mb-2 text-xl font-bold text-on-surface">Segurança e dados protegidos</h3>
                  <p className="text-sm leading-relaxed text-on-surface-variant">
                    Verificação de titularidade do CPF/CNPJ e login em duas etapas (2FA) para proteger a conta e os dados
                    dos seus pacientes.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── PARA QUEM É ── */}
        <section id="para-quem" className="border-t border-outline-variant/40 px-4 py-16 sm:px-6 sm:py-24">
          <div className="mx-auto max-w-7xl">
            <div className="mb-14 text-center">
              <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-primary">Para quem é</p>
              <h2 className="text-3xl font-black tracking-tight text-balance text-on-surface sm:text-4xl md:text-5xl">
                Para quem organiza
                <br />
                consulta, equipe e paciente
              </h2>
              <p className="mx-auto mt-4 max-w-2xl text-lg text-on-surface-variant">
                Do autônomo à clínica com várias unidades: mesma base de agenda, comunicação e página pública — ajustada
                ao seu porte.
              </p>
            </div>
            <div className="grid gap-6 md:grid-cols-3">
              {[
                {
                  title: 'Profissional solo',
                  desc: 'Agenda do dia, link público e prontuário sem planilha paralela.',
                  icon: Sparkles,
                },
                {
                  title: 'Clínica com equipe',
                  desc: 'Vários profissionais e serviços, com uma visão da operação para recepção e gestão.',
                  icon: Users,
                },
                {
                  title: 'Múltiplas unidades',
                  desc: 'Unidades e disponibilidade separadas, sem perder o controle dos horários.',
                  icon: Globe,
                },
              ].map(({ title, desc, icon: Icon }) => (
                <div
                  key={title}
                  className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-5 sm:p-8 text-center md:text-left"
                >
                  <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-primary/30 bg-primary/10">
                    <Icon className="h-5 w-5 text-primary" />
                  </div>
                  <h3 className="mb-2 text-lg font-bold text-on-surface">{title}</h3>
                  <p className="text-sm leading-relaxed text-on-surface-variant">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── PLANOS TEASER ── */}
        <MarketingPricingTeaser />

        {/* ── FEATURE: PARA PROFISSIONAIS ── */}
        <section className="border-t border-outline-variant/40 px-4 py-16 sm:px-6 sm:py-24">
          <div className="mx-auto grid max-w-7xl items-center gap-16 lg:grid-cols-2">
            <div>
              <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-primary">Para Profissionais</p>
              <h2 className="mb-6 text-3xl font-black tracking-tight text-balance text-on-surface sm:text-4xl md:text-5xl">
                Você define serviços e horários.
                <br />
                O restante segue a regra que você configurou.
              </h2>
              <p className="mb-8 text-lg leading-relaxed text-on-surface-variant">
                Cadastre duração, intervalos, bloqueios e feriados. Sua página de agendamento entra no ar assim que
                você configurar serviços e horários.
              </p>
              <ul className="mb-10 space-y-4">
                {[
                  'Cadastro de serviços com duração por consulta',
                  'Bloqueio de horários, feriados e agenda temporária por data',
                  'Link de campanha para divulgar horários específicos',
                  'Auto-aceite de agendamentos, quando configurado',
                  'Landing com a identidade visual da clínica',
                  'Vários profissionais e disponibilidade por localização',
                ].map((f) => (
                  <li key={f} className="flex items-start gap-3 text-sm text-on-surface-variant">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    {f}
                  </li>
                ))}
              </ul>
              <Link
                href="/register"
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl gradient-primary px-6 py-3 text-sm font-bold text-on-primary transition hover:brightness-105"
              >
                Criar conta grátis
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="space-y-4 rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-6 shadow-ambient">
              <div className="mb-2 flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <KlieenLogo variant="icon" className="h-8 w-8 shrink-0" />
                  <span className="truncate text-sm font-semibold text-on-surface-variant">
                    Ilustração · Agenda do dia
                  </span>
                </div>
                <span className="shrink-0 text-xs font-semibold text-primary">Exemplo</span>
              </div>
              {mockAppointments.map((a) => (
                <div
                  key={a.time}
                  className="flex items-center justify-between rounded-xl border border-outline-variant/40 bg-surface-container-low px-4 py-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-on-surface">{a.service}</p>
                    <p className="mt-0.5 text-xs text-outline">{a.patient}</p>
                  </div>
                  <span className="rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
                    {a.time}
                  </span>
                </div>
              ))}
              <div className="flex items-center justify-between rounded-xl bg-primary px-4 py-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-on-primary/70">Indicador (exemplo)</p>
                  <p className="mt-0.5 text-2xl font-black text-on-primary">Visão do dia</p>
                </div>
                <BarChart3 className="h-8 w-8 text-on-primary/80" />
              </div>
            </div>
          </div>
        </section>

        {/* ── FEATURE: PARA PACIENTES ── */}
        <section className="border-t border-outline-variant/40 px-4 py-16 sm:px-6 sm:py-24">
          <div className="mx-auto grid max-w-7xl items-center gap-16 lg:grid-cols-2">
            <div className="order-2 space-y-4 rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-6 shadow-ambient lg:order-1">
              <div className="py-4 text-center">
                <div className="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-xl border border-primary/30 bg-primary/10">
                  <KlieenLogo variant="icon" className="h-8 w-8" />
                </div>
                <p className="text-base font-bold text-on-surface">Exemplo de perfil</p>
                <p className="text-xs text-outline">Fluxo ilustrativo</p>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { t: '09:00', active: false },
                  { t: '09:30', active: false },
                  { t: '10:00', active: true },
                  { t: '10:30', active: false },
                  { t: '11:00', active: false },
                  { t: '14:00', active: false },
                ].map(({ t, active }) => (
                  <div
                    key={t}
                    className={`rounded-lg border px-3 py-2 text-center text-xs font-semibold ${
                      active
                        ? 'border-primary bg-primary text-on-primary'
                        : 'border-outline-variant bg-surface-container text-on-surface-variant'
                    }`}
                  >
                    {t}
                  </div>
                ))}
              </div>
              <div className="rounded-xl border border-outline-variant/40 bg-surface-container-low p-4">
                <p className="mb-1 text-xs text-on-surface-variant">Serviço selecionado</p>
                <p className="text-sm font-bold text-on-surface">Consulta</p>
                <p className="mt-0.5 text-xs text-primary">30 min · Profissional de exemplo</p>
              </div>
              <div className="flex items-center gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" />
                <p className="text-sm text-primary">
                  Agendamento confirmado — lembrete por WhatsApp conforme configuração da clínica.
                </p>
              </div>
            </div>

            <div className="order-1 lg:order-2">
              <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-primary">Para Pacientes</p>
              <h2 className="mb-6 text-3xl font-black tracking-tight text-balance text-on-surface sm:text-4xl md:text-5xl">
                Agendar pela página
                <br />
                do profissional ou da clínica
              </h2>
              <p className="mb-8 text-lg leading-relaxed text-on-surface-variant">
                O paciente vê horários livres, escolhe serviço e profissional na tela — sem depender da recepção para cada
                marcação.
              </p>
              <ul className="space-y-4">
                {[
                  'Horários disponíveis atualizados em tempo real',
                  'Escolha de profissional, serviço e unidade na página da clínica',
                  'Abrir link de campanha e ir direto ao horário certo',
                  'Confirmação e avisos por WhatsApp, quando a clínica configurar',
                  'Cancelamento e reagendamento pelo mesmo fluxo (conforme regras do negócio)',
                  'Avaliar o atendimento após a consulta, quando habilitado',
                ].map((f) => (
                  <li key={f} className="flex items-start gap-3 text-sm text-on-surface-variant">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    {f}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ── PRODUCTIVITY COMPARISON ── */}
        <section className="border-t border-outline-variant/40 px-4 py-16 sm:px-6 sm:py-24">
          <div className="mx-auto max-w-7xl">
            <div className="mb-14 text-center">
              <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-primary">Eficiência</p>
              <h2 className="text-3xl font-black tracking-tight text-balance text-on-surface sm:text-4xl md:text-5xl">
                Menos planilhas.
                <br />
                Mais atendimentos.
              </h2>
              <p className="mx-auto mt-4 max-w-2xl text-lg text-on-surface-variant">
                Agenda, confirmações e acompanhamento da operação no mesmo sistema.
              </p>
            </div>

            <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-2">
              <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-6">
                <p className="mb-6 text-xs font-semibold uppercase tracking-wider text-outline">Sem o KLIEEN</p>
                <ul className="space-y-3">
                  {withoutUs.map((item) => (
                    <li
                      key={item}
                      className="flex items-center gap-3 text-sm text-outline line-through decoration-outline-variant"
                    >
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-outline-variant" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl bg-primary p-6">
                <p className="mb-6 text-xs font-semibold uppercase tracking-wider text-on-primary/70">Com o KLIEEN</p>
                <ul className="space-y-3">
                  {withUs.map((item) => (
                    <li key={item} className="flex items-center gap-3 text-sm text-on-primary">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-on-primary/80" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* ── COMO COMEÇAR ── */}
        <section id="como-comecar" className="border-t border-outline-variant/40 bg-surface-container-low/50 px-4 py-16 sm:px-6 sm:py-24">
          <div className="mx-auto max-w-7xl">
            <div className="mb-14 text-center">
              <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-primary">Como começar</p>
              <h2 className="text-3xl font-black tracking-tight text-balance text-on-surface sm:text-4xl md:text-5xl">
                No ar em três passos
              </h2>
              <p className="mx-auto mt-4 max-w-2xl text-lg text-on-surface-variant">
                Sem instalação e sem cartão de crédito para começar.
              </p>
            </div>
            <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-3">
              {startSteps.map((step, i) => (
                <div
                  key={step.title}
                  className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-6"
                >
                  <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-base font-black text-on-primary">
                    {i + 1}
                  </div>
                  <p className="mb-2 text-base font-bold text-on-surface">{step.title}</p>
                  <p className="text-sm leading-relaxed text-on-surface-variant">{step.body}</p>
                </div>
              ))}
            </div>
            <div className="mt-12 flex justify-center">
              <Link
                href="/register"
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl gradient-primary px-8 py-4 text-sm font-bold text-on-primary transition hover:brightness-105 sm:w-auto"
              >
                Criar conta grátis
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>

        {/* ── FINAL CTA ── */}
        <section className="relative overflow-x-hidden bg-primary px-4 py-20 text-center sm:px-6 sm:py-28">
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-[500px] w-[500px] rounded-full bg-on-primary/[0.04] blur-[100px]" />
          </div>
          <div className="relative mx-auto max-w-2xl">
            <h2 className="mb-6 text-3xl font-black tracking-tight text-balance text-on-primary sm:text-5xl md:text-6xl">
              Comece a organizar seu consultório hoje
            </h2>
            <p className="mb-10 text-lg text-on-primary/70">
              Crie sua conta grátis e tenha agenda, WhatsApp, prontuário e a página do seu consultório num só lugar.
              Sem cartão de crédito para começar.
            </p>
            <div className="flex flex-col items-center justify-center">
              <Link
                href="/register"
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-surface-container-lowest px-8 py-4 text-sm font-bold text-primary transition-colors hover:bg-surface-container-low sm:w-auto"
              >
                Criar conta grátis
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <p className="mt-8 text-sm text-on-primary/70">
              Tem dúvidas?{' '}
              <a
                {...getMarketingCommunityAnchorProps()}
                className="cursor-pointer underline decoration-on-primary/40 underline-offset-4 hover:text-on-primary"
              >
                Fale com a gente no grupo da comunidade
              </a>
              .
            </p>
          </div>
        </section>
      </main>

      {/* ── FOOTER ── */}
      <footer className="border-t border-outline-variant/40 bg-surface-container-low px-4 py-10 pb-[calc(2.5rem+env(safe-area-inset-bottom,0px))] sm:px-6 sm:py-12">
        <div className="mx-auto max-w-7xl">
          <div className="mb-12 flex flex-col justify-between gap-10 md:flex-row">
            <div className="max-w-xs">
              <div className="mb-4 flex items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-outline-variant/30 bg-surface-container-low">
                  <KlieenLogo variant="icon" className="h-6 w-6" />
                </div>
                <span className="text-base font-extrabold tracking-tight text-on-surface">KLIEEN</span>
              </div>
              <p className="text-sm leading-relaxed text-on-surface-variant">
                Sistema de agenda e atendimento para profissionais, consultórios e clínicas de saúde.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
              <div>
                <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-outline">Produto</p>
                <ul className="space-y-3 text-sm text-on-surface-variant">
                  <li>
                    <a href="#features" className="cursor-pointer transition-colors hover:text-on-surface">
                      Recursos
                    </a>
                  </li>
                  <li>
                    <Link href="/planos" className="cursor-pointer transition-colors hover:text-on-surface">
                      Planos
                    </Link>
                  </li>
                  <li>
                    <Link href="/register" className="cursor-pointer transition-colors hover:text-on-surface">
                      Criar conta
                    </Link>
                  </li>
                  <li>
                    <Link href="/ajuda" className="cursor-pointer transition-colors hover:text-on-surface">
                      Central de ajuda
                    </Link>
                  </li>
                </ul>
              </div>
              <div>
                <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-outline">Projeto</p>
                <ul className="space-y-3 text-sm text-on-surface-variant">
                  {getMarketingCommunityAnchorProps() ? (
                    <li>
                      <a
                        {...getMarketingCommunityAnchorProps()!}
                        className="cursor-pointer transition-colors hover:text-on-surface"
                      >
                        Canal Conecta KS Club
                      </a>
                    </li>
                  ) : (
                    <li>Klieen by ConectaKS</li>
                  )}
                </ul>
              </div>
              <div>
                <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-outline">Legal</p>
                <ul className="space-y-3 text-sm text-on-surface-variant">
                  <li>
                    <Link href="/politica-de-privacidade" className="cursor-pointer transition-colors hover:text-on-surface">
                      Privacidade
                    </Link>
                  </li>
                  <li>
                    <Link href="/termos-de-uso" className="cursor-pointer transition-colors hover:text-on-surface">
                      Termos de uso
                    </Link>
                  </li>
                  <li>
                    <Link href="/politica-de-cookies" className="cursor-pointer transition-colors hover:text-on-surface">
                      Cookies
                    </Link>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="border-t border-outline-variant/40 pt-8">
            <p className="mb-2 text-xs font-semibold text-on-surface-variant">
              Agenda, confirmações e o link do seu consultório — KLIEEN
            </p>
            <KlieenCompanyFooter
              copyrightClassName="text-xs text-outline"
              developerClassName="mt-1 text-[11px] text-outline/80"
            />
          </div>
        </div>
      </footer>
    </div>
  )
}

const mockAppointments = [
  { service: 'Consulta', patient: 'Paciente A.', time: '09:00' },
  { service: 'Campanha · Retorno', patient: 'Paciente B.', time: '09:30' },
  { service: 'Avaliação', patient: 'Paciente C.', time: '10:30' },
]

const withoutUs = [
  'Agenda por WhatsApp manual',
  'Planilhas Excel para controle',
  'Ligações para confirmar consultas',
  'Indicadores anotados à mão',
  'Pouca visão do funil de agendamentos',
]

const withUs = [
  'Prontuário, atendimentos e equipe num painel único',
  'Confirmações e lembretes automáticos por WhatsApp',
  'Links de campanha para redes sociais e WhatsApp',
  'Retornos programados com lembretes automáticos',
  'Página pública com a marca do consultório — galeria, textos e vídeos',
  'Financeiro, relatórios e indicadores da operação',
  'Agenda online e link de agendamento para o paciente',
]

const startSteps = [
  {
    title: 'Crie sua conta grátis',
    body: 'Cadastre-se em minutos, sem cartão de crédito. Conta pessoal ou empresarial para o seu consultório.',
  },
  {
    title: 'Configure serviços, horários e sua página',
    body: 'Siga o checklist guiado no painel — unidades, serviços, equipe, página e WhatsApp. Sua página pública entra no ar em minutos após as primeiras configurações.',
  },
  {
    title: 'Receba agendamentos e confirmações',
    body: 'O paciente marca pelo seu link e recebe confirmações e lembretes por WhatsApp — você acompanha tudo no painel.',
  },
]
