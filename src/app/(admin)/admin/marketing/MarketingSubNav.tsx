'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const tabs = [
  { href: '/admin/marketing/coupons', label: 'Cupons' },
  { href: '/admin/marketing/beta-codes', label: 'Códigos beta' },
]

export function MarketingSubNav() {
  const pathname = usePathname()

  return (
    <nav className="mb-6 flex gap-2 border-b border-outline-variant/30 pb-px">
      {tabs.map((tab) => {
        const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`)
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`cursor-pointer border-b-2 px-3 py-2 text-sm font-semibold transition-colors ${
              active
                ? 'border-primary text-primary'
                : 'border-transparent text-outline hover:text-on-surface'
            }`}
          >
            {tab.label}
          </Link>
        )
      })}
    </nav>
  )
}
