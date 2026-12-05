import 'server-only'

import type { Browser, Page } from 'puppeteer-core'
import { PDFDocument } from 'pdf-lib'
import { CLINICAL_RECORD_PDF_PAGINATION_CSS } from './clinical-print-css'
import type { PaperSize } from '../types/prescription'
import { resolveChromeLaunchConfig } from './resolve-chrome-executable'
import { hardenPdfPage, prepareSafePdfHtml } from './pdf-render-guard'

type PdfFormat = 'A4' | 'A5'

function toPdfFormat(paperSize: PaperSize): PdfFormat {
  return paperSize === 'a5' ? 'A5' : 'A4'
}

/** Documento autocontido (sem rede): carregar e decodificar imagens embutidas é rápido. */
const SET_CONTENT_TIMEOUT_MS = 10_000
const IMAGE_WAIT_TIMEOUT_MS = 3_000
const PDF_RENDER_TIMEOUT_MS = 25_000

export type RenderPdfOptions = {
  /** Chamado para cada requisição abortada pelo Chromium (diagnóstico/smoke). */
  onBlockedRequest?: (url: string) => void
}

async function waitForImages(page: Page) {
  await Promise.race([
    page.evaluate(async () => {
      const images = Array.from(document.images)
      await Promise.all(
        images.map(
          img =>
            new Promise<void>(resolve => {
              if (img.complete) {
                resolve()
                return
              }
              img.addEventListener('load', () => resolve(), { once: true })
              img.addEventListener('error', () => resolve(), { once: true })
            }),
        ),
      )
    }),
    new Promise<void>(resolve => setTimeout(resolve, IMAGE_WAIT_TIMEOUT_MS)),
  ])
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timeout`)), timeoutMs)
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

async function printSimpleDocument(page: Page, format: PdfFormat): Promise<Uint8Array> {
  return withTimeout(
    page.pdf({
      format,
      printBackground: true,
      preferCSSPageSize: true,
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
    }),
    PDF_RENDER_TIMEOUT_MS,
    'PDF render',
  )
}

async function printVisiblePage(page: Page, format: PdfFormat): Promise<Uint8Array> {
  return withTimeout(
    page.pdf({
      format,
      printBackground: true,
      preferCSSPageSize: false,
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
    }),
    PDF_RENDER_TIMEOUT_MS,
    'PDF render',
  )
}

async function renderClinicalRecordPdf(page: Page, format: PdfFormat): Promise<Uint8Array> {
  const pageCount = await page.evaluate(() => {
    return document.querySelectorAll('#clinical-record-print-root .clinical-record-page').length
  })

  if (pageCount <= 1) {
    const single = await printVisiblePage(page, format)
    return single
  }

  const merged = await PDFDocument.create()

  for (let index = 0; index < pageCount; index++) {
    await page.evaluate((activeIndex) => {
      const pages = document.querySelectorAll('#clinical-record-print-root .clinical-record-page')
      pages.forEach((pageEl, idx) => {
        const el = pageEl as HTMLElement
        if (idx === activeIndex) {
          el.style.setProperty('display', 'block', 'important')
        } else {
          el.style.setProperty('display', 'none', 'important')
        }
      })
    }, index)

    const slice = await printVisiblePage(page, format)

    const doc = await PDFDocument.load(slice)
    const copied = await merged.copyPages(doc, doc.getPageIndices())
    for (const copiedPage of copied) {
      merged.addPage(copiedPage)
    }
  }

  await page.evaluate(() => {
    document.querySelectorAll('#clinical-record-print-root .clinical-record-page').forEach((pageEl) => {
      ;(pageEl as HTMLElement).style.setProperty('display', 'block', 'important')
    })
  })

  return merged.save()
}

/** Renderiza HTML (do cliente ou persistido) num Chromium sem JS e sem acesso à rede. */
export async function renderHtmlToPdfBuffer(
  html: string,
  paperSize: PaperSize,
  options: RenderPdfOptions = {},
): Promise<Buffer> {
  const safeHtml = await prepareSafePdfHtml(html)
  const puppeteerCore = await import('puppeteer-core')
  const launchConfig = await resolveChromeLaunchConfig()
  const format = toPdfFormat(paperSize)
  const isClinicalRecord = safeHtml.includes('clinical-record-print-root')

  let browser: Browser | null = null
  let blockedRequests = 0

  try {
    browser = await puppeteerCore.default.launch({
      args: launchConfig.args,
      defaultViewport: launchConfig.defaultViewport,
      executablePath: launchConfig.executablePath,
      headless: launchConfig.headless,
    })

    const page = await browser.newPage()
    await hardenPdfPage(page, url => {
      blockedRequests += 1
      options.onBlockedRequest?.(url)
    })
    await page.setContent(safeHtml, { waitUntil: 'domcontentloaded', timeout: SET_CONTENT_TIMEOUT_MS })
    await waitForImages(page)
    await page.emulateMediaType('print')

    if (isClinicalRecord) {
      await page.addStyleTag({ content: CLINICAL_RECORD_PDF_PAGINATION_CSS })
    }

    const pdf = isClinicalRecord
      ? await renderClinicalRecordPdf(page, format)
      : await printSimpleDocument(page, format)

    return Buffer.from(pdf)
  } finally {
    if (blockedRequests > 0) console.warn(`[render-pdf] ${blockedRequests} requisição(ões) bloqueada(s)`)
    await browser?.close()
  }
}
