/**
 * Parte (e) do smoke-clinical-reads-scope: rota export-pdf. Usa o dev server em 127.0.0.1:3000
 * com o cookie de sessão local quando ele responde; senão chama o handler direto. Só casos que
 * não renderizam PDF (401, 404, 409 de documento sem HTML), então não abre Chromium.
 */
import { fail } from './smoke-owner-helpers.ts'

type Actor = () => Promise<void>
type Jar = { __klieenCookieJar?: Record<string, string> }
type Reply = { status: number; body: string }
type Transport = (body: Record<string, unknown>, withSession: boolean) => Promise<Reply>

const BASE = 'http://127.0.0.1:3000'
const ROUTE = '/api/clinical-documents/export-pdf'

export type ExportPdfCases = {
  asIntruder: Actor
  asGuest: Actor
  asSec: Actor
  asOwnerB: Actor
  foreignToGuest: string
  prescriptionA: string
  receiptA: string
  receiptB: string
  foreignBusinessId: string
}

async function devServerUp(): Promise<boolean> {
  try {
    const res = await fetch(`${BASE}/login`, { redirect: 'manual', signal: AbortSignal.timeout(8000) })
    return res.status > 0
  } catch {
    return false
  }
}

function sessionCookieHeader(): string {
  const jar = (globalThis as Jar).__klieenCookieJar ?? {}
  return Object.entries(jar).map(([name, value]) => `${name}=${encodeURIComponent(value)}`).join('; ')
}

const httpTransport: Transport = async (body, withSession) => {
  const res = await fetch(`${BASE}${ROUTE}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: BASE,
      ...(withSession ? { cookie: sessionCookieHeader() } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  })
  return { status: res.status, body: await res.text() }
}

const directTransport: Transport = async (body, withSession) => {
  const { POST } = await import('../src/app/api/clinical-documents/export-pdf/route.ts')
  const jar = globalThis as Jar
  const saved = jar.__klieenCookieJar
  if (!withSession) jar.__klieenCookieJar = {}
  try {
    const res = await POST(new Request(`${BASE}${ROUTE}`, { method: 'POST', body: JSON.stringify(body) }))
    return { status: res.status, body: await res.text() }
  } finally {
    jar.__klieenCookieJar = saved
  }
}

export async function checkExportPdf(cases: ExportPdfCases) {
  const viaHttp = await devServerUp()
  const send = viaHttp ? httpTransport : directTransport
  console.log(`(e) export-pdf via ${viaHttp ? 'HTTP no dev server (127.0.0.1:3000)' : 'handler direto (dev server sem resposta)'}`)

  const expect = async (label: string, actor: Actor | null, body: Record<string, unknown>, status: number) => {
    if (actor) await actor()
    const reply = await send(body, actor !== null)
    if (reply.status !== status) fail(`${label}: status ${reply.status} (esperado ${status})`)
    console.log(`(e) ${label}: ${reply.status}`)
    return reply.body
  }
  const randomDoc = { source: 'document', id: crypto.randomUUID() }
  const randomFicha = { source: 'ficha', id: crypto.randomUUID() }

  await expect('sem sessão (HTML do cliente)', null, { html: '<p>x</p>', businessId: cases.foreignBusinessId }, 401)

  const intruderBody = await expect('intruso exporta recibo de A', cases.asIntruder, { source: 'document', id: cases.receiptA }, 404)
  const intruderMissing = await expect('intruso exporta documento inexistente', cases.asIntruder, randomDoc, 404)
  if (intruderBody !== intruderMissing) fail('(e) 404 do intruso revela existência (corpo difere do inexistente)')

  const guestBody = await expect('convidado exporta ficha de B', cases.asGuest, { source: 'ficha', id: cases.foreignToGuest }, 404)
  const guestMissing = await expect('convidado exporta ficha inexistente', cases.asGuest, randomFicha, 404)
  if (guestBody !== guestMissing) fail('(e) 404 do convidado revela existência')

  const secBody = await expect('secretariado exporta receita de A', cases.asSec, { source: 'document', id: cases.prescriptionA }, 404)
  const secMissing = await expect('secretariado exporta documento inexistente', cases.asSec, randomDoc, 404)
  if (secBody !== secMissing) fail('(e) 404 do secretariado revela existência')

  await expect('secretariado exporta recibo de A (no escopo, sem HTML)', cases.asSec, { source: 'document', id: cases.receiptA }, 409)
  await expect('dono (seletor B) exporta recibo de B com businessId alheio no corpo', cases.asOwnerB, {
    source: 'document', id: cases.receiptB, businessId: cases.foreignBusinessId,
  }, 409)
}
