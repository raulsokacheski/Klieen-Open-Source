import Link from 'next/link'
import { ArrowLeft, SearchX } from 'lucide-react'
import { KlieenLogo } from '@/components/brand/KlieenLogo'
import { KlieenCompanyFooter } from '@/components/legal/KlieenCompanyFooter'

export default function SlugNotFound() {
  return (
    <div className="h-full overflow-y-auto bg-surface dark:bg-surface flex flex-col">

      {/* Dark hero — matches the public profile page style */}
      <div
        className="relative overflow-hidden px-6 pt-5 pb-16"
        style={{ background: 'linear-gradient(160deg, #001e27 0%, #003d4f 55%, #005061 100%)' }}
      >
        {/* Blurred background orbs */}
        <div className="absolute top-[-60px] right-[-60px] w-[320px] h-[320px] rounded-full opacity-20 blur-[80px] pointer-events-none" style={{ background: '#18697d' }} />
        <div className="absolute bottom-[-40px] left-[-40px] w-[200px] h-[200px] rounded-full opacity-15 blur-[60px] pointer-events-none" style={{ background: '#005061' }} />

        {/* Nav */}
        <div className="relative flex items-center justify-between mb-14">
          <Link href="/" className="flex items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/25 bg-white/95">
              <KlieenLogo variant="icon" className="h-5 w-5" />
            </div>
            <span className="text-sm font-bold text-white/90 tracking-tight">KLIEEN</span>
          </Link>
          <Link
            href="/"
            className="flex items-center gap-1.5 text-xs font-semibold text-white/70 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Voltar
          </Link>
        </div>

        {/* Icon + heading */}
        <div className="relative flex flex-col items-center text-center">
          <div
            className="w-20 h-20 rounded-2xl flex items-center justify-center mb-6"
            style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.14)', backdropFilter: 'blur(12px)' }}
          >
            <SearchX className="w-9 h-9 text-white/70" strokeWidth={1.5} />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold mb-4" style={{ background: 'rgba(255,255,255,0.10)', color: 'rgba(255,255,255,0.75)', border: '1px solid rgba(255,255,255,0.14)' }}>
            <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
            Página não encontrada
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight mb-3">
            Clínica não encontrada
          </h1>
          <p className="text-sm text-white/60 max-w-xs leading-relaxed">
            Esta página de agendamento não existe ou foi desativada pelo profissional.
          </p>
        </div>
      </div>

      {/* Body */}
      <main className="flex-1 flex flex-col items-center px-6 py-12 text-center">
        {/* Info card */}
        <div
          className="w-full max-w-sm rounded-2xl p-6 mb-8"
          style={{ background: 'linear-gradient(135deg, rgba(0,80,97,0.06), rgba(24,105,125,0.04))', border: '1px solid rgba(0,80,97,0.12)' }}
        >
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-primary/25 bg-primary/5">
            <KlieenLogo variant="icon" className="h-8 w-8" />
          </div>
          <p className="text-sm text-on-surface-variant dark:text-on-surface-variant leading-relaxed">
            Verifique se o link está correto. Se você recebeu esse link de um profissional,
            entre em contato diretamente para obter o endereço atualizado.
          </p>
        </div>

        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-semibold text-on-primary px-6 py-3 rounded-2xl transition-opacity hover:opacity-90 mb-3"
          style={{ background: 'linear-gradient(135deg, #005061, #18697d)' }}
        >
          <ArrowLeft className="w-4 h-4" />
          Página inicial
        </Link>

        <p className="text-xs text-on-surface-variant/50 dark:text-on-surface-variant/50 mt-2">
          Procurando sua clínica?{' '}
          <Link href="/" className="text-primary dark:text-primary hover:underline font-medium">
            Busque aqui
          </Link>
        </p>
      </main>

      {/* Footer */}
      <footer className="flex flex-col items-center gap-2 border-t border-outline-variant/20 py-5 dark:border-outline-variant/20">
        <p className="px-6 text-xs text-on-surface-variant/50">
          Agendamento com{' '}
          <Link href="/" className="font-semibold text-primary hover:underline dark:text-primary">
            KLIEEN
          </Link>
        </p>
        <KlieenCompanyFooter
          className="text-center"
          showCopyright={false}
          variant="compact"
          developerClassName="text-[10px] text-on-surface-variant/40"
        />
        <div className="flex items-center justify-center gap-4 px-6">
          <Link href="/termos-de-uso" className="text-xs text-on-surface-variant/50 transition-colors hover:text-primary">
            Termos
          </Link>
          <span className="text-outline-variant/40">·</span>
          <Link href="/politica-de-privacidade" className="text-xs text-on-surface-variant/50 transition-colors hover:text-primary">
            Privacidade
          </Link>
        </div>
      </footer>
    </div>
  )
}
