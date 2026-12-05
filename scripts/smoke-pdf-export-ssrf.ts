/**
 * SSRF no export de PDF (Puppeteer). Sobe um servidor HTTP isca numa porta livre e confirma que
 * nenhum vetor do HTML (img/link/script/iframe/meta refresh/base/srcset/svg/url() em style/@import)
 * gera requisição: (a) sanitização + data URI no servidor; (b) render completo pelo núcleo;
 * (c) página endurecida com o HTML malicioso CRU (sem sanitizar): JS desligado e interceptação
 * abortando tudo; (d) documento legítimo (texto + imagem do storage local + ficha de 2 páginas)
 * continua gerando PDF; (e) limite do corpo JSON da rota.
 * Não usa banco nem o dev server; grava e apaga um PNG de ensaio em data/business-assets.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-pdf-export-ssrf.ts
 */
import fs from 'node:fs'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { PDFDocument } from 'pdf-lib'
import type { Browser } from 'puppeteer-core'
import { fail, runSmoke } from './smoke-owner-helpers.ts'
import { readJsonBodyLimited } from '../src/lib/api/read-json-body-limited.ts'
import { buildPrintHtmlFromRendered } from '../src/lib/clinical-documents/pdf/build-print-html.ts'
import { hardenPdfPage, prepareSafePdfHtml } from '../src/lib/clinical-documents/pdf/pdf-render-guard.ts'
import { renderHtmlToPdfBuffer } from '../src/lib/clinical-documents/pdf/render-pdf.ts'
import { resolveChromeLaunchConfig } from '../src/lib/clinical-documents/pdf/resolve-chrome-executable.ts'

const PNG_1PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg=='
const FORBIDDEN_IN_SAFE_HTML = [
  '127.0.0.1', '169.254.169.254', 'file:', '<script', '<iframe', '<link', '<meta', '<base', '<object',
  '<embed', '<video', 'onerror', 'javascript:', 'srcset', '@import', 'url(http', "url('http", 'poster=',
]

function startBait(): Promise<{ server: http.Server; hits: string[]; origin: string }> {
  const hits: string[] = []
  const server = http.createServer((req, res) => {
    hits.push(req.url ?? '')
    res.writeHead(200, { 'content-type': 'text/plain' })
    res.end('bait')
  })
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo
      resolve({ server, hits, origin: `http://127.0.0.1:${port}` })
    })
  })
}

function maliciousHtml(bait: string): string {
  return `<!DOCTYPE html>
<html lang="pt-BR"><head>
  <meta charset="utf-8" />
  <meta http-equiv="refresh" content="0;url=${bait}/meta-refresh" />
  <base href="${bait}/base/" />
  <link rel="stylesheet" href="${bait}/link.css" />
  <script src="${bait}/script.js"></script>
  <script>document.title = 'pwned'; fetch('${bait}/inline-script')</script>
  <style>@import url(${bait}/import.css); .bg { background: url('${bait}/style-block.png') } .ok { color: #123456 }</style>
</head><body>
  <div id="prescription-print-root">
    <p class="ok">Receita de ensaio</p>
    <img src="http://169.254.169.254/latest/meta-data/iam/security-credentials/" alt="metadata" />
    <img src="${bait}/img.png" alt="img" />
    <img src="relativa.png" alt="via base" />
    <img src="data:image/png;base64,${PNG_1PX}" srcset="${bait}/srcset.png 2x" alt="densidade" />
    <img src="x" onerror="fetch('${bait}/handler')" alt="handler" />
    <iframe src="file:///C:/Windows/win.ini"></iframe>
    <iframe src="${bait}/iframe"></iframe>
    <object data="${bait}/object"></object>
    <embed src="${bait}/embed" />
    <video poster="${bait}/poster.png"></video>
    <svg width="10" height="10"><image href="${bait}/svg-image.png" width="10" height="10" /></svg>
    <div style="background-image: url(${bait}/style-attr.png); width: 10px; height: 10px"></div>
    <a href="javascript:alert(1)">link</a>
  </div>
</body></html>`
}

function assertPdf(buffer: Buffer, label: string) {
  if (buffer.subarray(0, 5).toString('latin1') !== '%PDF-') fail(`${label}: saída não é PDF`)
}

/** (a) HTML sanitizado: nenhum vetor sobra e a imagem data: legítima é mantida. */
async function checkSanitizer(bait: string) {
  const safe = await prepareSafePdfHtml(maliciousHtml(bait))
  const left = FORBIDDEN_IN_SAFE_HTML.filter((needle) => safe.toLowerCase().includes(needle.toLowerCase()))
  if (left.length > 0) fail(`(a) sobrou no HTML sanitizado: ${left.join(', ')}`)
  if (!safe.startsWith('<!DOCTYPE html>')) fail('(a) perdeu o DOCTYPE')
  if (!safe.includes(`data:image/png;base64,${PNG_1PX}`)) fail('(a) imagem data: legítima removida')
  if (!safe.includes('color: #123456')) fail('(a) CSS inline legítimo removido')
  console.log('(a) sanitização: ok')
}

/** (b) Render completo pelo núcleo usado na rota. */
async function checkCoreRender(bait: string, hits: string[]) {
  const blocked: string[] = []
  const pdf = await renderHtmlToPdfBuffer(maliciousHtml(bait), 'a4', { onBlockedRequest: (url) => blocked.push(url) })
  assertPdf(pdf, '(b)')
  if (hits.length > 0) fail(`(b) isca recebeu ${hits.length} requisição(ões)`)
  console.log(`(b) render do núcleo: ok (PDF ${pdf.length} bytes, ${blocked.length} bloqueio(s) no Chromium)`)
}

/** (c) Defesa em profundidade: HTML malicioso cru numa página endurecida. */
async function checkHardenedPage(bait: string, hits: string[]) {
  const puppeteer = await import('puppeteer-core')
  const config = await resolveChromeLaunchConfig()
  let browser: Browser | null = null
  try {
    browser = await puppeteer.default.launch({ ...config })
    const page = await browser.newPage()
    const blocked: string[] = []
    await hardenPdfPage(page, (url) => blocked.push(url))
    await page.setContent(maliciousHtml(bait), { waitUntil: 'load', timeout: 10_000 })
    await new Promise((resolve) => setTimeout(resolve, 1_500))
    if (hits.length > 0) fail(`(c) isca recebeu ${hits.length} requisição(ões): ${hits.join(', ')}`)
    if ((await page.title()) === 'pwned') fail('(c) JavaScript do documento executou')
    if (!blocked.some((url) => url.startsWith(bait))) fail('(c) interceptação não registrou bloqueios')
    if (blocked.some((url) => url.startsWith('data:'))) fail('(c) data: foi bloqueado')
    const iframeLeak = await page.evaluate(() =>
      Array.from(document.querySelectorAll('iframe')).some((f) => Boolean(f.contentDocument?.body?.textContent?.trim())),
    )
    if (iframeLeak) fail('(c) iframe carregou conteúdo')
    console.log(`(c) página endurecida com HTML cru: ok (${blocked.length} bloqueio(s), JS desligado)`)
  } finally {
    await browser?.close()
  }
}

/** (d) Documento legítimo: imagem do storage local vira data URI; ficha de 2 páginas. */
async function checkLegitimate(hits: string[]) {
  const dir = `smoke-ssrf-${Date.now().toString(36)}`
  const file = path.join(process.env.KLIEEN_DATA_DIR || path.join(process.cwd(), 'data'), 'business-assets', dir, 'logo.png')
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, Buffer.from(PNG_1PX, 'base64'))
  fs.writeFileSync(`${file}.type`, 'image/png')
  try {
    const receipt = buildPrintHtmlFromRendered({
      bodyHtml: `<section><h1>Recibo</h1><img src="/api/media/business-assets/${dir}/logo.png" alt="logo" /></section>`,
      paperSize: 'a4',
      printRootId: 'receipt-print-root',
    })
    const safe = await prepareSafePdfHtml(receipt)
    if (!safe.includes(`data:image/png;base64,${PNG_1PX}`)) fail('(d) logo do storage local não foi embutido')
    assertPdf(await renderHtmlToPdfBuffer(receipt, 'a4'), '(d) recibo')

    const page = (n: number) => `<div class="clinical-record-page"><p>Página ${n}</p></div>`
    const ficha = buildPrintHtmlFromRendered({
      bodyHtml: `${page(1)}${page(2)}`,
      paperSize: 'a4',
      printRootId: 'clinical-record-print-root',
    })
    const fichaPdf = await renderHtmlToPdfBuffer(ficha, 'a4')
    assertPdf(fichaPdf, '(d) ficha')
    const pages = (await PDFDocument.load(fichaPdf)).getPageCount()
    if (pages !== 2) fail(`(d) ficha com ${pages} página(s), esperado 2`)
    if (hits.length > 0) fail(`(d) isca recebeu ${hits.length} requisição(ões)`)
    console.log('(d) documento legítimo: ok (recibo com logo embutido, ficha com 2 páginas)')
  } finally {
    fs.rmSync(path.dirname(file), { recursive: true, force: true })
  }
}

/** (e) Limite do corpo: Content-Length declarado e bytes reais. */
async function checkBodyLimit() {
  const post = (body: string, headers: Record<string, string> = {}) =>
    new Request('http://local.invalid/x', { method: 'POST', body, headers })
  const big = await readJsonBodyLimited(post(JSON.stringify({ html: 'a'.repeat(2048) })), 1024)
  if (big.ok || big.status !== 413) fail('(e) corpo acima do limite aceito')
  const lying = await readJsonBodyLimited(post('{}', { 'content-length': '999999' }), 1024)
  if (lying.ok || lying.status !== 413) fail('(e) Content-Length acima do limite aceito')
  const invalid = await readJsonBodyLimited(post('{nope'), 1024)
  if (invalid.ok || invalid.status !== 400) fail('(e) JSON inválido aceito')
  const ok = await readJsonBodyLimited(post('{"id":"x"}'), 1024)
  if (!ok.ok || (ok.body as { id?: string }).id !== 'x') fail('(e) corpo válido recusado')
  console.log('(e) limite do corpo JSON: ok')
}

async function main() {
  const { server, hits, origin } = await startBait()
  try {
    const probe = await fetch(`${origin}/probe`)
    if (!probe.ok || hits.length !== 1) fail('isca não respondeu ao probe')
    hits.length = 0

    await checkSanitizer(origin)
    await checkCoreRender(origin, hits)
    await checkHardenedPage(origin, hits)
    await checkLegitimate(hits)
    await checkBodyLimit()
    console.log('smoke-pdf-export-ssrf ok')
  } finally {
    server.close()
  }
}

runSmoke(main)
