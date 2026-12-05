import Link from 'next/link'
import type { Metadata } from 'next'
import { Download, Smartphone } from 'lucide-react'
import { KlieenLogo } from '@/components/brand/KlieenLogo'
import { getCurrentMobileAppRelease } from '@/lib/actions/mobile-app-release'
import { formatAppReleaseFileSize } from '@/lib/mobile-app-release'

export const metadata: Metadata = {
  title: 'Baixar app — KLIEEN',
  description: 'Baixe o aplicativo Android do KLIEEN para testar no celular.',
  robots: { index: false, follow: false },
}

export const dynamic = 'force-dynamic'

function updatedLabel(iso: string) {
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default async function AppDownloadPage() {
  const release = await getCurrentMobileAppRelease()

  return (
    <div className="flex min-h-[100dvh] flex-col bg-background text-foreground">
      <header className="border-b border-outline-variant/40 pt-[env(safe-area-inset-top,0px)]">
        <div className="mx-auto flex h-14 max-w-lg items-center px-4">
          <Link href="/" className="flex cursor-pointer items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-outline-variant/30 bg-surface-container-low">
              <KlieenLogo variant="icon" className="h-7 w-7" priority />
            </div>
            <span className="text-base font-extrabold tracking-tight text-on-surface">KLIEEN</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-10">
        <div className="flex flex-col items-center text-center">
          <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10">
            <Smartphone className="h-8 w-8 text-primary" aria-hidden />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-on-surface">App Android</h1>
          <p className="mt-2 max-w-sm text-sm text-on-surface-variant">
            Instale o APK no celular para testar o KLIEEN. Em alguns aparelhos é preciso permitir
            instalação de fontes desconhecidas.
          </p>
        </div>

        {release ? (
          <div className="mt-8 space-y-4">
            <div className="rounded-2xl bg-surface-container-low px-5 py-4 text-left dark:bg-surface-container">
              <p className="text-xs font-extrabold uppercase tracking-widest text-outline">Versão</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-on-surface">v{release.version}</p>
              <p className="mt-2 text-xs text-outline">
                {formatAppReleaseFileSize(release.file_size_bytes)} · atualizado em{' '}
                {updatedLabel(release.updated_at)}
              </p>
              {release.notes ? (
                <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-on-surface-variant">
                  {release.notes}
                </p>
              ) : null}
            </div>

            <a
              href="/api/app/download"
              className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90"
            >
              <Download className="h-5 w-5 shrink-0" aria-hidden />
              Baixar APK
            </a>
          </div>
        ) : (
          <div className="mt-8 rounded-2xl border border-dashed border-outline-variant/50 bg-surface-container-low/60 px-5 py-8 text-center">
            <p className="text-base font-semibold text-on-surface">App em breve</p>
            <p className="mt-2 text-sm text-on-surface-variant">
              Nenhuma versão disponível para download no momento.
            </p>
          </div>
        )}
      </main>
    </div>
  )
}
