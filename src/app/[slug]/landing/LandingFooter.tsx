import Link from 'next/link'
import { Sparkles, Instagram, Facebook, MessageCircle } from 'lucide-react'
import { KlieenCompanyFooter } from '@/components/legal/KlieenCompanyFooter'

interface Props {
  businessName: string
  whatsappUrl: string | null
  instagramUrl: string | null
  facebookUrl: string | null
  uiTexts: {
    btn_whatsapp: string
    btn_instagram: string
    btn_facebook: string
    footer_copyright_text: string
    footer_terms_label: string
    footer_privacy_label: string
    footer_cookies_label: string
    footer_powered_by_text: string
  }
}

export function LandingFooter({
  businessName,
  whatsappUrl,
  instagramUrl,
  facebookUrl,
  uiTexts,
}: Props) {
  const year = new Date().getFullYear()
  const whatsappLabel = uiTexts.btn_whatsapp.trim()
  const instagramLabel = uiTexts.btn_instagram.trim()
  const facebookLabel = uiTexts.btn_facebook.trim()
  const copyrightText = uiTexts.footer_copyright_text.trim()
  const poweredByText = uiTexts.footer_powered_by_text.trim()
  const legalLinks = [
    { href: '/termos-de-uso', label: uiTexts.footer_terms_label.trim() },
    { href: '/politica-de-privacidade', label: uiTexts.footer_privacy_label.trim() },
    { href: '/politica-de-cookies', label: uiTexts.footer_cookies_label.trim() },
  ].filter((item) => item.label)

  return (
    <footer
      className="border-t mt-10"
      style={{ borderColor: 'color-mix(in srgb, var(--lp-on-surface) 8%, transparent)' }}
    >
      <div className="lp-container py-10 flex flex-col gap-6 items-center text-center">
        <p className="lp-display text-2xl font-semibold">{businessName}</p>

        <div className="flex flex-wrap items-center justify-center gap-3 text-sm">
          {whatsappUrl && whatsappLabel ? (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="lp-btn lp-btn-outline text-xs px-4 py-2"
            >
              <MessageCircle className="w-3.5 h-3.5" /> {whatsappLabel}
            </a>
          ) : null}
          {instagramUrl && instagramLabel ? (
            <a
              href={instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="lp-btn lp-btn-outline text-xs px-4 py-2"
            >
              <Instagram className="w-3.5 h-3.5" /> {instagramLabel}
            </a>
          ) : null}
          {facebookUrl && facebookLabel ? (
            <a
              href={facebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="lp-btn lp-btn-outline text-xs px-4 py-2"
            >
              <Facebook className="w-3.5 h-3.5" /> {facebookLabel}
            </a>
          ) : null}
        </div>

        {copyrightText ? (
          <p className="text-xs" style={{ color: 'var(--lp-muted)' }}>
            &copy; {year} {businessName}. {copyrightText}
          </p>
        ) : null}

        {legalLinks.length > 0 ? (
          <div
            className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px]"
            style={{ color: 'var(--lp-muted)' }}
          >
            {legalLinks.map((item, index) => (
              <div key={item.href} className="flex items-center gap-x-4 gap-y-1">
                {index > 0 ? <span>·</span> : null}
                <Link href={item.href} className="hover:underline">
                  {item.label}
                </Link>
              </div>
            ))}
          </div>
        ) : null}

        {poweredByText ? (
          <Link
            href="/"
            className="mt-2 inline-flex items-center gap-1.5 text-[11px]"
            style={{ color: 'var(--lp-muted)' }}
          >
            <Sparkles className="w-3 h-3" />
            {poweredByText}{' '}
            <strong style={{ color: 'var(--lp-on-surface)' }}>KLIEEN</strong>
          </Link>
        ) : null}

        <KlieenCompanyFooter
          className="text-center [&>p]:text-[10px]"
          showCopyright={false}
          variant="compact"
          developerClassName="text-[color:var(--lp-muted)]"
        />
      </div>
    </footer>
  )
}
