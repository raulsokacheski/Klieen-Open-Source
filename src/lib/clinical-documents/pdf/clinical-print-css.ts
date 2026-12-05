/** Folha explícita no fim do HTML. Sem `var()` — Chromium antigo ignora e cai em Letter. */
export function clinicalPdfPageSizeStyle(paperSize: 'a4' | 'a5'): string {
  const size = paperSize === 'a5' ? 'A5' : 'A4'
  return `<style id="clinical-pdf-page-size">@media print{@page{size:${size};margin:0}}</style>`
}

/** Regras críticas de impressão/PDF — alinhadas a globals.css (clinical-documents print). */
export const CLINICAL_PRINT_CSS = `
  html[data-paper-size='a4'] { --print-page-size: A4; }
  html[data-paper-size='a5'] { --print-page-size: A5; }

  .document-paper-frame-viewport,
  .document-paper-frame-slot {
    display: contents !important;
    overflow: visible !important;
    width: auto !important;
    height: auto !important;
  }

  .document-paper-frame-paper {
    transform: none !important;
    width: auto !important;
  }

  #clinical-record-print-root,
  .clinical-record-print-root {
    --clinical-pad-y: 5mm;
    --clinical-pad-x: 7mm;
    --clinical-font-size: 9pt;
    --clinical-line-height: 1.2;
    --clinical-page-min-h: 297mm;
    --clinical-page-max-w: 210mm;
    text-transform: uppercase;
  }

  #clinical-record-print-root.clinical-record-a5 {
    --clinical-pad-y: 4mm;
    --clinical-pad-x: 5mm;
    --clinical-font-size: 7.5pt;
    --clinical-page-min-h: 210mm;
    --clinical-page-max-w: 148mm;
  }

  #clinical-record-print-root .clinical-record-page {
    display: flex;
    flex-direction: column;
    width: 100%;
    max-width: var(--clinical-page-max-w);
    min-height: auto;
    padding: var(--clinical-pad-y) var(--clinical-pad-x);
    font-size: var(--clinical-font-size);
    line-height: var(--clinical-line-height);
    box-sizing: border-box;
  }

  /* margin 0: o padding fica no print-root / via (evita margem dupla no PDF). */
  @page { size: var(--print-page-size, A4); margin: 0; }

  html, body {
    margin: 0;
    padding: 0;
    background: #fff;
    color: #0f172a;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  #prescription-print-root,
  #declaration-print-root,
  #receipt-print-root,
  #clinical-record-print-root,
  #prescription-print-root *,
  #declaration-print-root *,
  #receipt-print-root *,
  #clinical-record-print-root * {
    font-family: Arial, Helvetica, 'Segoe UI', sans-serif !important;
    box-sizing: border-box;
  }

  #clinical-record-print-root .clinical-record-page {
    font-size: 9pt !important;
    line-height: 1.2 !important;
  }

  #clinical-record-print-root .clinical-section-title {
    font-size: 9pt !important;
    font-weight: 700 !important;
  }

  #clinical-record-print-root .clinical-title-row h2 {
    font-size: 11pt !important;
    font-weight: 700 !important;
  }

  #clinical-record-print-root .clinical-label,
  #clinical-record-print-root .clinical-subtitle {
    font-size: 8pt !important;
    font-weight: 700 !important;
  }

  #clinical-record-print-root .clinical-text,
  #clinical-record-print-root .clinical-cell,
  #clinical-record-print-root .clinical-table {
    font-size: 8.5pt !important;
    line-height: 1.2 !important;
  }

  #clinical-record-print-root .clinical-hint {
    font-size: 7.5pt !important;
  }

  #clinical-record-print-root .oph-exam-print-block,
  #clinical-record-print-root .oph-exam-print-block * {
    font-size: 8pt !important;
    line-height: 1.15 !important;
  }

  #clinical-record-print-root .oph-exam-print-header {
    font-weight: 700 !important;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }

  #clinical-record-print-root.clinical-record-a5 .clinical-record-page {
    font-size: 7.5pt !important;
  }

  #clinical-record-print-root.clinical-record-a5 .clinical-section-title {
    font-size: 7.5pt !important;
  }

  #clinical-record-print-root.clinical-record-a5 .clinical-title-row h2 {
    font-size: 9pt !important;
  }

  #clinical-record-print-root.clinical-record-a5 .clinical-label,
  #clinical-record-print-root.clinical-record-a5 .clinical-subtitle {
    font-size: 7pt !important;
  }

  #clinical-record-print-root.clinical-record-a5 .clinical-text,
  #clinical-record-print-root.clinical-record-a5 .clinical-cell,
  #clinical-record-print-root.clinical-record-a5 .clinical-table {
    font-size: 7pt !important;
  }

  #clinical-record-print-root.clinical-record-a5 .clinical-hint {
    font-size: 6.5pt !important;
  }

  #clinical-record-print-root.clinical-record-a5 .oph-exam-print-block,
  #clinical-record-print-root.clinical-record-a5 .oph-exam-print-block * {
    font-size: 7pt !important;
  }

  #prescription-print-root,
  #declaration-print-root,
  #receipt-print-root {
    font-size: 11pt !important;
    line-height: 1.35 !important;
    width: 100% !important;
    max-width: none !important;
    padding: 10mm !important;
  }

  /* Recibo: padding só na via — evita margem dupla (root + via). */
  #receipt-print-root {
    padding: 0 !important;
  }

  #clinical-record-print-root {
    padding: 0 !important;
    width: 100% !important;
    max-width: none !important;
  }

  #clinical-record-print-root .clinical-record-page {
    display: flex !important;
    box-shadow: none !important;
  }

  .clinical-record-page-break {
    break-before: page;
    page-break-before: always;
  }

  #receipt-print-root .receipt-via-block {
    padding: 10mm !important;
    break-inside: avoid;
  }

  #receipt-print-root.receipt-two-copies .receipt-via-block {
    padding: 8mm !important;
  }

  /* Mantém grid do DocumentHeader (não forçar flex — logo sumia / desalinhava). */
  .document-print-header {
    align-items: start !important;
    width: 100% !important;
    visibility: visible !important;
    break-inside: avoid;
  }

  .document-print-header .document-print-logo {
    flex-shrink: 0 !important;
    max-width: none !important;
    justify-self: end !important;
  }

  .document-print-footer {
    display: block !important;
  }

  #clinical-record-print-root .clinical-block {
    break-inside: avoid;
    page-break-inside: avoid;
  }

  #clinical-record-print-root .clinical-cell {
    overflow-wrap: anywhere;
    word-break: break-word;
  }
`

/** Estilos para impressão ficha — usado com renderização página a página no Puppeteer. */
export const CLINICAL_RECORD_PDF_PAGINATION_CSS = `
  @page {
    size: var(--print-page-size, A4);
    margin: 0;
  }

  #clinical-record-print-root {
    display: block !important;
    padding: 0 !important;
    width: 100% !important;
    max-width: none !important;
  }

  #clinical-record-print-root .clinical-record-page {
    display: block !important;
    width: 100% !important;
    max-width: none !important;
    min-height: auto !important;
    height: auto !important;
    overflow: visible !important;
    box-shadow: none !important;
    box-sizing: border-box !important;
  }

  .clinical-record-preview-toolbar,
  .print\\:hidden,
  [data-pdf-exclude="true"] {
    display: none !important;
  }

  #psicanalise-record-print-root {
    display: block !important;
    width: 100% !important;
    max-width: none !important;
    margin: 0 auto !important;
    background: #fff !important;
    color: #000 !important;
    box-shadow: none !important;
  }

  #psicanalise-record-print-root,
  #psicanalise-record-print-root * {
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }

  #psicanalise-record-print-root .psychoanalysis-record-page {
    display: block !important;
    width: 100% !important;
    max-width: none !important;
    min-height: auto !important;
    height: auto !important;
    overflow: visible !important;
    box-shadow: none !important;
    box-sizing: border-box !important;
  }
`
