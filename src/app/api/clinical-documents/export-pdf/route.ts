import { NextResponse } from 'next/server'
import { createClient } from '@/lib/db-client/server'
import { requireBusinessOwnerPlanFeature } from '@/lib/plans/plan-gates'
import { resolveOperationalCallerCtx } from '@/lib/dashboard/caller-scope'
import type { OperationalCallerCtx } from '@/lib/dashboard/operational-booking-scope'
import { assertClinicalReadScope } from '@/lib/clinical-documents/clinical-read-scope'
import {
  decryptClinicalPayload,
  decryptRenderedHtml,
} from '@/lib/clinical-documents/crypto'
import type { ClinicalDocumentRow, ClinicalFichaRecordRow } from '@/lib/clinical-documents/db-types'
import {
  buildPrintHtmlFromRendered,
  isFullPrintHtmlDocument,
  resolvePrintRootId,
} from '@/lib/clinical-documents/pdf/build-print-html'
import { MAX_PDF_HTML_LENGTH } from '@/lib/clinical-documents/pdf/pdf-render-guard'
import { renderHtmlToPdfBuffer } from '@/lib/clinical-documents/pdf/render-pdf'
import { rewriteClinicalHtmlAssetUrls } from '@/lib/clinical-documents/pdf/resolve-public-asset-url'
import { readJsonBodyLimited } from '@/lib/api/read-json-body-limited'
import { isPaperSize, type PaperSize } from '@/lib/clinical-documents/types/prescription'
import { isClinicalDocumentType } from '@/lib/clinical-documents/types/specialty-context'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
/** Puppeteer + Chromium no serverless costuma levar >10s (limite padrão Vercel). */
export const maxDuration = 60

/** HTML de até 6 MB serializado em JSON (escapes) + campos pequenos. */
const MAX_BODY_BYTES = 8 * 1024 * 1024
const TOO_LARGE = 'Documento muito grande para exportar.'
const NOT_FOUND = 'Documento não encontrado.'

type SessionClient = Awaited<ReturnType<typeof createClient>>

/** O negócio vem sempre da sessão; `businessId` no corpo é ignorado. */
type ExportPdfBody = {
  html?: unknown
  paperSize?: unknown
  source?: unknown
  id?: unknown
  documentType?: unknown
}

type StoredExport = {
  bodyHtml: string
  printRootId: string
  filenameBase: string
  payloadPaper: unknown
}

function safeFilename(base: string): string {
  return base.replace(/[^\w\-]+/g, '_').slice(0, 80) || 'documento'
}

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status })
}

function pdfResponse(pdfBuffer: Buffer, filenameBase: string) {
  return new NextResponse(new Uint8Array(pdfBuffer), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${safeFilename(filenameBase)}.pdf"`,
      'Cache-Control': 'no-store',
    },
  })
}

/** Ficha/documento do negócio da sessão e no escopo do papel; senão `null` (404 sem distinção). */
async function loadStoredExport(
  supabase: SessionClient,
  ctx: OperationalCallerCtx,
  source: 'document' | 'ficha',
  id: string,
): Promise<{ row: ClinicalFichaRecordRow | ClinicalDocumentRow; stored: StoredExport } | null> {
  const table = source === 'ficha' ? 'clinical_ficha_records' : 'clinical_documents'
  const { data, error } = await supabase
    .from(table)
    .select('*')
    .eq('id', id)
    .eq('business_id', ctx.businessId)
    .maybeSingle()

  const row = data as ClinicalFichaRecordRow | ClinicalDocumentRow | null
  if (error || !row || !(await assertClinicalReadScope(supabase, ctx, row))) return null

  const isFicha = source === 'ficha'
  const documentType = isFicha ? null : (row as ClinicalDocumentRow).document_type
  return {
    row,
    stored: {
      bodyHtml: decryptRenderedHtml(row.rendered_html_enc),
      printRootId: resolvePrintRootId(isFicha ? 'ficha' : documentType!),
      filenameBase: isFicha
        ? `ficha-${(row as ClinicalFichaRecordRow).specialty_context}`
        : documentType!,
      payloadPaper: decryptClinicalPayload(row.payload_enc).paperSize,
    },
  }
}

async function loadDefaultPaperSize(supabase: SessionClient, businessId: string): Promise<PaperSize> {
  const { data: settingsRow } = await supabase
    .from('business_clinical_document_settings')
    .select('default_paper_size')
    .eq('business_id', businessId)
    .maybeSingle()
  return isPaperSize(settingsRow?.default_paper_size) ? settingsRow.default_paper_size : 'a4'
}

async function exportClientHtml(htmlFromClient: string, paperSizeRaw: unknown) {
  if (htmlFromClient.length > MAX_PDF_HTML_LENGTH) return jsonError(TOO_LARGE, 413)
  const paperSize = isPaperSize(paperSizeRaw) ? paperSizeRaw : 'a4'
  const resolvedHtml = rewriteClinicalHtmlAssetUrls(htmlFromClient)
  return pdfResponse(await renderHtmlToPdfBuffer(resolvedHtml, paperSize), 'documento-clinico')
}

async function exportStored(supabase: SessionClient, ctx: OperationalCallerCtx, body: ExportPdfBody) {
  const source = body.source
  const id = typeof body.id === 'string' ? body.id.trim() : ''
  if (!id) return jsonError('Parâmetros obrigatórios ausentes.', 400)
  if (source !== 'document' && source !== 'ficha') return jsonError('Origem inválida.', 400)

  const loaded = await loadStoredExport(supabase, ctx, source, id)
  if (!loaded) return jsonError(source === 'ficha' ? 'Ficha não encontrada.' : NOT_FOUND, 404)

  const documentTypeRaw = body.documentType
  if (
    source === 'document' &&
    typeof documentTypeRaw === 'string' &&
    isClinicalDocumentType(documentTypeRaw) &&
    documentTypeRaw !== (loaded.row as ClinicalDocumentRow).document_type
  ) {
    return jsonError('Tipo de documento não confere.', 400)
  }

  const { bodyHtml, printRootId, filenameBase, payloadPaper } = loaded.stored
  if (!bodyHtml) {
    return jsonError('Documento sem HTML persistido. Salve novamente pelo editor.', 409)
  }

  const paperSize = isPaperSize(payloadPaper)
    ? payloadPaper
    : await loadDefaultPaperSize(supabase, ctx.businessId)

  const html = isFullPrintHtmlDocument(bodyHtml)
    ? bodyHtml
    : buildPrintHtmlFromRendered({ bodyHtml, paperSize, printRootId })

  if (html.length > MAX_PDF_HTML_LENGTH) return jsonError(TOO_LARGE, 413)

  return pdfResponse(await renderHtmlToPdfBuffer(html, paperSize), filenameBase)
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return jsonError('Não autenticado.', 401)

    const ctx = await resolveOperationalCallerCtx()
    if (!ctx) return jsonError('Sem permissão.', 403)

    const parsed = await readJsonBodyLimited(request, MAX_BODY_BYTES)
    if (!parsed.ok) return jsonError(parsed.status === 413 ? TOO_LARGE : 'Dados inválidos.', parsed.status)
    const body = parsed.body as ExportPdfBody | null
    if (!body || typeof body !== 'object') return jsonError('Dados inválidos.', 400)

    const planGate = await requireBusinessOwnerPlanFeature(ctx.businessId, 'prontuario', 'create')
    if ('error' in planGate) return jsonError(planGate.error, 403)

    const htmlFromClient = typeof body.html === 'string' ? body.html.trim() : ''
    if (htmlFromClient) return exportClientHtml(htmlFromClient, body.paperSize)

    return exportStored(supabase, ctx, body)
  } catch (err) {
    console.error('[export-pdf]', err instanceof Error ? err.message : err)
    return jsonError('Não foi possível gerar o PDF. Tente novamente.', 500)
  }
}
