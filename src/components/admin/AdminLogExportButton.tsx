'use client'

import { Download } from 'lucide-react'

type Props = {
  exportPath: string
  filterParams: Record<string, string | undefined>
  label?: string
}

function buildExportHref(exportPath: string, filterParams: Record<string, string | undefined>): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(filterParams)) {
    if (value) params.set(key, value)
  }
  const qs = params.toString()
  return qs ? `${exportPath}?${qs}` : exportPath
}

export function AdminLogExportButton({
  exportPath,
  filterParams,
  label = 'Baixar logs (JSON)',
}: Props) {
  const href = buildExportHref(exportPath, filterParams)

  return (
    <a
      href={href}
      download
      className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-outline-variant/40 bg-surface px-4 py-2.5 text-xs font-semibold text-on-surface transition hover:bg-surface-container-highest/50"
    >
      <Download className="h-4 w-4" />
      {label}
    </a>
  )
}
