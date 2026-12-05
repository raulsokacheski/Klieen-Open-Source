import { klieenDeveloperNotice, klieenLegalEntityLine, KLIEEN_COMPANY } from '@/lib/company/klieen-company'

interface KlieenCompanyFooterProps {
  className?: string
  copyrightClassName?: string
  developerClassName?: string
  /** Texto opcional depois da linha de crédito. */
  copyrightSuffix?: string
  showCopyright?: boolean
  /** "full" exibe o crédito do software; "compact" exibe o operador, se configurado. */
  variant?: 'full' | 'compact'
}

export function KlieenCompanyFooter({
  className,
  copyrightClassName,
  developerClassName,
  copyrightSuffix,
  showCopyright = true,
  variant = 'full',
}: KlieenCompanyFooterProps) {
  const year = new Date().getFullYear()
  const developerText = variant === 'compact' ? klieenLegalEntityLine() : klieenDeveloperNotice()

  return (
    <div className={className}>
      {showCopyright ? (
        <p className={copyrightClassName}>
          © {year} {KLIEEN_COMPANY.productCredit}. Licença MIT.
          {copyrightSuffix ? ` ${copyrightSuffix}` : null}
        </p>
      ) : null}
      <p className={developerClassName}>{developerText}</p>
    </div>
  )
}
