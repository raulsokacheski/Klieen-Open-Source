import Link from 'next/link'
import { KlieenLogo } from '@/components/brand/KlieenLogo'
import { KlieenCompanyFooter } from '@/components/legal/KlieenCompanyFooter'
import { klieenLegalEntityParagraph } from '@/lib/company/klieen-company'

type LegalSection = {
  title: string
  paragraphs?: string[]
  items?: string[]
}

interface LegalDocumentProps {
  eyebrow: string
  title: string
  summary: string
  updatedAt: string
  sections: LegalSection[]
}

export function LegalDocument({ eyebrow, title, summary, updatedAt, sections }: LegalDocumentProps) {
  return (
    <main className="h-full overflow-y-auto bg-[radial-gradient(circle_at_top,_rgba(0,80,97,0.12),_transparent_45%),linear-gradient(180deg,_var(--color-surface-container-lowest)_0%,_var(--color-surface)_100%)] px-4 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-outline-variant/40 bg-surface-container-low py-2 pl-2 pr-4 text-sm font-semibold text-on-surface transition-colors hover:border-primary/40 hover:text-primary"
          >
            <KlieenLogo variant="icon" className="h-8 w-8" />
            <span>KLIEEN</span>
          </Link>

          <div className="flex flex-wrap items-center justify-end gap-3 text-sm text-on-surface-variant">
            <Link className="cursor-pointer transition-colors hover:text-primary" href="/politica-de-privacidade">
              Política de Privacidade
            </Link>
            <Link className="cursor-pointer transition-colors hover:text-primary" href="/termos-de-uso">
              Termos de Uso
            </Link>
            <Link className="cursor-pointer transition-colors hover:text-primary" href="/politica-de-cookies">
              Política de Cookies
            </Link>
          </div>
        </div>

        <section className="overflow-hidden rounded-[28px] border border-outline-variant/40 bg-surface-container-lowest shadow-ambient">
          <div className="border-b border-outline-variant/30 bg-surface-container-low px-6 py-8 sm:px-10">
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-primary">{eyebrow}</p>
            <h1 className="mt-3 max-w-3xl text-3xl font-black tracking-tight text-on-surface sm:text-4xl">{title}</h1>
            <p className="mt-4 max-w-3xl text-sm leading-7 text-on-surface-variant sm:text-base">{summary}</p>
            <p className="mt-4 max-w-3xl text-sm leading-6 text-on-surface-variant">{klieenLegalEntityParagraph()}</p>
            <p className="mt-4 text-xs font-medium uppercase tracking-[0.18em] text-outline">Última atualização: {updatedAt}</p>
          </div>

          <article className="px-6 py-8 sm:px-10 sm:py-10">
            <div className="grid gap-6 lg:grid-cols-[minmax(0,220px)_minmax(0,1fr)]">
              <aside className="h-fit rounded-2xl border border-outline-variant/30 bg-surface-container-low px-5 py-5">
                <p className="text-sm font-semibold text-on-surface">Resumo</p>
                <p className="mt-2 text-sm leading-6 text-on-surface-variant">{summary}</p>
              </aside>

              <div className="space-y-8">
                {sections.map(section => (
                  <section key={section.title} className="space-y-4">
                    <h2 className="text-xl font-bold text-on-surface sm:text-2xl">{section.title}</h2>

                    {(section.paragraphs ?? []).map(paragraph => (
                      <p key={paragraph} className="text-sm leading-7 text-on-surface-variant sm:text-[15px]">
                        {paragraph}
                      </p>
                    ))}

                    {section.items && section.items.length > 0 && (
                      <ul className="space-y-3 rounded-2xl border border-outline-variant/30 bg-surface-container-low px-5 py-5 text-sm leading-7 text-on-surface-variant">
                        {section.items.map(item => (
                          <li key={item} className="flex gap-3">
                            <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                ))}
              </div>
            </div>
          </article>
        </section>

        <KlieenCompanyFooter
          className="space-y-1 px-1 text-center"
          copyrightClassName="text-xs text-on-surface-variant"
          developerClassName="text-[11px] text-outline"
        />
      </div>
    </main>
  )
}