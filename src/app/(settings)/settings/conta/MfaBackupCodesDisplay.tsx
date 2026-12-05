'use client'

import { useState } from 'react'
import { Check, Copy, Download } from 'lucide-react'
import { formatBackupCodesForDownload } from '@/lib/auth/mfa-backup-codes'

type Props = {
  codes: string[]
  title?: string
  description?: string
}

export function MfaBackupCodesDisplay({
  codes,
  title = 'Códigos de backup',
  description = 'Guarde estes códigos em local seguro. Cada um só funciona uma vez. Eles não serão exibidos novamente.',
}: Props) {
  const [copied, setCopied] = useState(false)

  async function handleCopyAll() {
    try {
      await navigator.clipboard.writeText(formatBackupCodesForDownload(codes))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* clipboard indisponível */
    }
  }

  function handleDownload() {
    const blob = new Blob([formatBackupCodesForDownload(codes)], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'klieen-codigos-backup-2fa.txt'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="overflow-hidden rounded-2xl border-2 border-dashed border-primary-fixed-dim/50 bg-gradient-to-b from-primary-fixed/10 to-surface-container-high/20">
      <div className="border-b border-primary/10 bg-primary/[0.04] px-4 py-3.5">
        <p className="text-sm font-semibold text-on-surface">{title}</p>
        <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">{description}</p>
      </div>

      <div className="p-4">
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {codes.map((code) => (
            <li
              key={code}
              className="rounded-xl border border-outline-variant/30 bg-surface-container-lowest px-3 py-2.5 text-center font-mono text-sm font-semibold tracking-wider text-primary"
            >
              {code}
            </li>
          ))}
        </ul>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={handleCopyAll}
          className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-outline-variant/50 px-3 py-2 text-xs font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-high sm:min-h-11"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-primary" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Copiado' : 'Copiar todos'}
        </button>
        <button
          type="button"
          onClick={handleDownload}
          className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-on-primary transition-opacity hover:opacity-90 sm:min-h-11"
        >
          <Download className="h-3.5 w-3.5" />
          Baixar .txt
        </button>
        </div>
      </div>
    </div>
  )
}
