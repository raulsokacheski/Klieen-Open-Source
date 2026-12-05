import type { PaperSize } from '../types/prescription'

import { CLINICAL_PRINT_CSS, clinicalPdfPageSizeStyle } from './clinical-print-css'
import { rewriteClinicalHtmlAssetUrls } from './resolve-public-asset-url'

type BuildPrintHtmlOptions = {
  /** Conteúdo HTML interno (sem wrapper html/body). */
  bodyHtml: string
  paperSize: PaperSize
  printRootId?: string
  dataset?: Record<string, string | undefined>
}

/**
 * Monta documento HTML completo a partir de HTML persistido (servidor).
 * O client NÃO envia HTML bruto — apenas document_id/ficha_id na API de PDF.
 */
export function buildPrintHtmlFromRendered({
  bodyHtml,
  paperSize,
  printRootId = 'clinical-doc-print-root',
  dataset,
}: BuildPrintHtmlOptions): string {
  const htmlAttrs = [`lang="pt-BR"`, `data-paper-size="${paperSize}"`]
  for (const [key, value] of Object.entries(dataset ?? {})) {
    if (value !== undefined) {
      htmlAttrs.push(`data-${key}="${value}"`)
    }
  }

  const pageSizeVar = paperSize === 'a5' ? 'A5' : 'A4'
  const resolvedBody = rewriteClinicalHtmlAssetUrls(bodyHtml)

  return `<!DOCTYPE html>
<html ${htmlAttrs.join(' ')}>
<head>
  <meta charset="utf-8" />
  <style>
    html { --print-page-size: ${pageSizeVar}; }
    ${CLINICAL_PRINT_CSS}
  </style>
</head>
<body>
  <div id="${printRootId}" class="clinical-doc-print-root">${resolvedBody}</div>
  ${clinicalPdfPageSizeStyle(paperSize)}
</body>
</html>`
}

/** Placeholder até portar renderizadores React server-side na Fase 2. */
export function buildStubDocumentBodyHtml(params: {
  title: string
  subtitle?: string
  patientName?: string
}): string {
  const { title, subtitle, patientName } = params
  return `
    <section style="padding: 24mm 18mm; max-width: 210mm; margin: 0 auto;">
      <h1 style="font-size: 14pt; margin: 0 0 8pt; text-transform: uppercase; letter-spacing: 0.04em;">${escapeHtml(title)}</h1>
      ${subtitle ? `<p style="font-size: 10pt; margin: 0 0 16pt; color: #475569;">${escapeHtml(subtitle)}</p>` : ''}
      ${patientName ? `<p style="font-size: 11pt; margin: 0 0 12pt;"><strong>Paciente:</strong> ${escapeHtml(patientName)}</p>` : ''}
      <p style="font-size: 9pt; color: #64748b; margin-top: 24pt;">Pré-visualização stub — layout completo na Fase 2.</p>
    </section>
  `.trim()
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function isFullPrintHtmlDocument(html: string): boolean {
  return html.trimStart().toLowerCase().startsWith('<!doctype')
}

export function resolvePrintRootId(documentType?: string): string {
  switch (documentType) {
    case 'prescription':
      return 'prescription-print-root'
    case 'declaration':
      return 'declaration-print-root'
    case 'receipt':
      return 'receipt-print-root'
    case 'ficha':
      return 'clinical-record-print-root'
    default:
      return 'clinical-doc-print-root'
  }
}
