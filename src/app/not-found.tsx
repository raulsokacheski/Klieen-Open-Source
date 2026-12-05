import Link from 'next/link'
import { Eye, ArrowLeft, Compass } from 'lucide-react'
import { KlieenCompanyFooter } from '@/components/legal/KlieenCompanyFooter'

export default function NotFound() {
  return (
    <div className="h-full overflow-y-auto bg-surface dark:bg-surface flex flex-col">

      {/* Top bar */}
      <header className="h-14 glass-nav flex items-center px-6 shrink-0">
        <Link href="/" className="flex items-center gap-2">
          <div className="w-7 h-7 gradient-primary rounded-lg flex items-center justify-center">
            <Eye className="w-3.5 h-3.5 text-on-primary" />
          </div>
          <span className="text-base font-bold text-primary dark:text-primary tracking-tight">KLIEEN</span>
        </Link>
      </header>

      {/* Body */}
      <main className="flex-1 flex flex-col items-center justify-center px-6 py-20 text-center">
        {/* Decorative orb */}
        <div className="relative mb-10">
          <div
            className="absolute inset-0 rounded-full blur-3xl opacity-20"
            style={{ background: 'radial-gradient(circle, #005061, transparent)', width: 220, height: 220, transform: 'translate(-50%, -50%)', top: '50%', left: '50%' }}
          />
          <div
            className="relative w-28 h-28 rounded-3xl flex items-center justify-center"
            style={{ background: 'linear-gradient(135deg, #001e27 0%, #003d4f 50%, #005061 100%)', boxShadow: '0 8px 40px rgba(0,80,97,0.30)' }}
          >
            <Compass className="w-12 h-12 text-white/80" strokeWidth={1.5} />
            <div
              className="absolute top-3 right-3 w-8 h-8 rounded-full blur-lg opacity-60"
              style={{ background: '#18697d' }}
            />
          </div>
        </div>

        {/* Error code */}
        <div className="mb-4">
          <span
            className="text-[88px] font-black leading-none tracking-tighter select-none"
            style={{
              background: 'linear-gradient(135deg, #005061, #18697d, #3a9db5)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}
          >
            404
          </span>
        </div>

        <h1 className="text-2xl font-bold text-on-surface dark:text-on-surface mb-3">
          Página não encontrada
        </h1>
        <p className="max-w-sm text-sm text-on-surface-variant dark:text-on-surface-variant leading-relaxed mb-10">
          O endereço que você digitou não existe ou foi removido.
          Verifique o link ou volte para a página inicial.
        </p>

        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-semibold text-on-primary px-6 py-3 rounded-2xl transition-opacity hover:opacity-90"
          style={{ background: 'linear-gradient(135deg, #005061, #18697d)' }}
        >
          <ArrowLeft className="w-4 h-4" />
          Ir para a página inicial
        </Link>
      </main>

      {/* Footer */}
      <footer className="flex flex-col items-center gap-2 border-t border-outline-variant/20 px-6 py-5 dark:border-outline-variant/20">
        <KlieenCompanyFooter
          className="text-center"
          copyrightClassName="text-xs text-on-surface-variant/50 dark:text-on-surface-variant/50"
          developerClassName="text-[11px] text-on-surface-variant/40"
        />
        <div className="flex items-center justify-center gap-4">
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
