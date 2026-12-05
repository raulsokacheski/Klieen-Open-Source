/**
 * Ficha e webhook Asaas no Postgres local, pelo mesmo cliente do painel.
 * Apaga o usuário de teste no fim. Não chama a API Asaas.
 */
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { hashPassword } from '../src/lib/auth/password'
import { decryptClinicalPayload, encryptClinicalPayload, encryptRenderedHtml } from '../src/lib/clinical-documents/crypto'
import { defaultClinicalSchemaConfig } from '../src/lib/clinical-documents/types/clinical-schema-config'
import { getAdminPool, getPool } from '../src/lib/db/client'
import { createPgSupabase } from '../src/lib/db/pg-supabase'

function loadEnvLocal() {
  const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env.local')
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq < 1) continue
    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    if (process.env[key] === undefined) process.env[key] = value
  }
}

function fail(message: string): never {
  throw new Error(message)
}

function rowId(data: unknown): string {
  if (!data || typeof data !== 'object' || !('id' in data)) return ''
  return String((data as { id: unknown }).id ?? '')
}

function ensureLocalSecrets() {
  if (!process.env.PROFILE_ENCRYPTION_KEY?.trim()) {
    process.env.PROFILE_ENCRYPTION_KEY = randomBytes(32).toString('hex')
  }
  if (!process.env.ASAAS_WEBHOOK_TOKEN?.trim()) {
    process.env.ASAAS_WEBHOOK_TOKEN = randomBytes(24).toString('hex')
  }
}

async function postWebhook(body: unknown): Promise<{ status: number; received: boolean }> {
  const token = process.env.ASAAS_WEBHOOK_TOKEN?.trim() ?? ''
  const { POST } = await import('../src/app/api/webhooks/asaas/route')
  const response = await POST(
    new Request('http://127.0.0.1:3000/api/webhooks/asaas', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'asaas-access-token': token,
      },
      body: JSON.stringify(body),
    }),
  )
  const json = response.status === 200 ? ((await response.json()) as { received?: boolean }) : null
  return { status: response.status, received: json?.received === true }
}

async function main() {
  loadEnvLocal()
  ensureLocalSecrets()

  const stamp = Date.now().toString(36)
  const email = `fase5-${stamp}@klieen.local`
  const patientName = `Paciente ${stamp}`
  const phone = `41${String(Date.now()).slice(-9)}`
  const schemaName = `Ficha ${stamp}`

  const owner = new pg.Client({
    host: process.env.POSTGRES_HOST,
    port: Number(process.env.POSTGRES_PORT ?? 5432),
    database: process.env.POSTGRES_DB ?? 'klieen',
    user: process.env.POSTGRES_USER_OWNER ?? 'klieen_owner',
    password: process.env.SERVICE_PASSWORD_64_OWNER || process.env.SERVICE_PASSWORD_OWNER,
  })
  await owner.connect()
  let userId: string | null = null

  try {
    const created = await owner.query<{ id: string }>(
      `WITH created AS (
         INSERT INTO auth.users (email, encrypted_password, email_confirmed_at, role, aud)
         VALUES ($1, $2, now(), 'authenticated', 'authenticated')
         RETURNING id
       )
       INSERT INTO public.app_users (id, email, password_hash, full_name, is_business_account, email_confirmed_at)
       SELECT id, $1, $2, 'Fase 5', true, now() FROM created
       RETURNING id`,
      [email, hashPassword('Fase5-local-1!')],
    )
    userId = created.rows[0]?.id ?? null
    if (!userId) fail('cadastro falhou')
    await owner.query(
      `INSERT INTO public.user_profiles (user_id, full_name, phone, is_business_account)
       VALUES ($1, 'Fase 5', $2, true)`,
      [userId, phone],
    )

    const db = createPgSupabase({ userId, email })
    const business = await db
      .from('businesses')
      .insert({
        user_id: userId,
        name: `Clinica ${stamp}`,
        slug: `fase5-${stamp}`,
        phone,
        city: 'Curitiba',
        state: 'PR',
      })
      .select('id')
      .single()
    const businessId = rowId(business.data)
    if (business.error || !businessId) fail(`negócio: ${business.error?.message ?? 'sem id'}`)

    const professional = await db
      .from('business_professionals')
      .insert({
        business_id: businessId,
        name: `Dra ${stamp}`,
        profession: 'Optometrista',
        practice_areas: ['optometria'],
        auto_accept_requests: false,
      })
      .select('id')
      .single()
    const professionalId = rowId(professional.data)
    if (professional.error || !professionalId) fail(`profissional: ${professional.error?.message ?? 'sem id'}`)

    const patient = await db
      .from('business_patients')
      .insert({
        business_id: businessId,
        canonical_name: patientName,
        canonical_phone: phone,
      })
      .select('id')
      .single()
    const patientId = rowId(patient.data)
    if (patient.error || !patientId) fail(`paciente: ${patient.error?.message ?? 'sem id'}`)

    const schema = await db
      .from('prontuario_schemas')
      .insert({
        business_id: businessId,
        name: schemaName,
        description: 'Ensaio local',
        color: '#006B7D',
        sort_order: 900,
        schema_kind: 'clinical_saude_ocular',
        clinical_config: defaultClinicalSchemaConfig(),
        is_active: true,
      })
      .select('id, name')
      .single()
    const schemaId = rowId(schema.data)
    if (schema.error || !schemaId) fail(`schema: ${schema.error?.message ?? 'sem id'}`)

    const schemas = await db
      .from('prontuario_schemas')
      .select('id, name')
      .eq('business_id', businessId)
      .is('deleted_at', null)
    const schemaRows = Array.isArray(schemas.data) ? schemas.data : []
    const schemaSeen = schemaRows.some((item) => rowId(item) === schemaId)
    console.log(`schema leitura ${schemaSeen ? 'ok' : 'ausente'}`)
    if (schemas.error || !schemaSeen) fail('schema não voltou na leitura')

    const prontuario = await db
      .from('patient_prontuarios')
      .insert({
        business_id: businessId,
        schema_id: schemaId,
        schema_name: schemaName,
        patient_phone: phone,
        patient_name: patientName,
        business_patient_id: patientId,
      })
      .select('id')
      .single()
    const prontuarioId = rowId(prontuario.data)
    if (prontuario.error || !prontuarioId) fail(`prontuário: ${prontuario.error?.message ?? 'sem id'}`)

    const prontuarios = await db
      .from('patient_prontuarios')
      .select('id, business_patient_id')
      .eq('business_id', businessId)
      .eq('schema_id', schemaId)
      .eq('business_patient_id', patientId)
      .maybeSingle()
    const prontuarioBack = rowId(prontuarios.data)
    console.log(`prontuario leitura ${prontuarioBack === prontuarioId ? 'ok' : 'ausente'}`)
    if (prontuarios.error || prontuarioBack !== prontuarioId) fail('prontuário não voltou na leitura')

    const payload = { patient: { fullName: patientName, phone } }
    const ficha = await db
      .from('clinical_ficha_records')
      .insert({
        business_id: businessId,
        business_patient_id: patientId,
        professional_id: professionalId,
        schema_id: schemaId,
        schema_name: schemaName,
        specialty_context: 'optometria',
        payload_enc: encryptClinicalPayload(payload),
        rendered_html_enc: encryptRenderedHtml(`<p>${patientName}</p>`),
        created_by: userId,
      })
      .select('id')
      .single()
    const fichaId = rowId(ficha.data)
    if (ficha.error || !fichaId) fail(`ficha: ${ficha.error?.message ?? 'sem id'}`)

    const fichaRead = await db
      .from('clinical_ficha_records')
      .select('*')
      .eq('id', fichaId)
      .eq('business_id', businessId)
      .maybeSingle()
    const fichaRow = fichaRead.data as { payload_enc?: Record<string, unknown> } | null
    const decoded = fichaRow?.payload_enc ? decryptClinicalPayload(fichaRow.payload_enc) : null
    const nameBack = (decoded?.patient as { fullName?: string } | undefined)?.fullName
    console.log(`ficha leitura ${nameBack === patientName ? 'ok' : 'ausente'}`)
    if (fichaRead.error || nameBack !== patientName) fail('ficha não voltou na leitura')
    console.log('prontuario ok')

    const paid = await postWebhook({
      event: 'PAYMENT_RECEIVED',
      payment: {
        id: `pay_ensaio_${stamp}`,
        status: 'RECEIVED',
        billingType: 'PIX',
        customer: `cus_ensaio_${stamp}`,
        subscription: `sub_ensaio_${stamp}`,
        externalReference: `${businessId}|pro`,
      },
    })
    console.log(`webhook pago ${paid.status}${paid.received ? ' recebido' : ''}`)
    if (paid.status !== 200 || !paid.received) fail('webhook de pagamento recusou o evento')

    const afterPaid = await owner.query<{ slug: string; notes: string | null; customer: string | null; subscription: string | null }>(
      `SELECT sp.slug, bs.notes, bs.asaas_customer_id AS customer, bs.asaas_subscription_id AS subscription
         FROM public.business_subscriptions bs
         JOIN public.subscription_plans sp ON sp.id = bs.plan_id
        WHERE bs.business_id = $1`,
      [businessId],
    )
    const paidRow = afterPaid.rows[0]
    const paidOk =
      paidRow?.slug === 'pro' &&
      paidRow.notes === 'asaas_paid_pro' &&
      paidRow.customer === `cus_ensaio_${stamp}` &&
      paidRow.subscription === `sub_ensaio_${stamp}`
    console.log(`assinatura paga ${paidOk ? 'ok' : 'divergente'}`)
    if (!paidOk) fail('pagamento não atualizou a assinatura')

    const overdue = await postWebhook({
      event: 'PAYMENT_OVERDUE',
      payment: {
        customer: `cus_ensaio_${stamp}`,
        subscription: `sub_ensaio_${stamp}`,
        externalReference: `${businessId}|pro`,
      },
    })
    const afterOverdue = await owner.query<{ notes: string | null; expires_at: Date | null; slug: string }>(
      `SELECT bs.notes, bs.expires_at, sp.slug
         FROM public.business_subscriptions bs
         JOIN public.subscription_plans sp ON sp.id = bs.plan_id
        WHERE bs.business_id = $1`,
      [businessId],
    )
    const overdueRow = afterOverdue.rows[0]
    const overdueOk =
      overdue.status === 200 &&
      overdue.received &&
      overdueRow?.notes === 'asaas_overdue' &&
      overdueRow.slug === 'pro' &&
      overdueRow.expires_at != null
    console.log(`webhook atraso ${overdue.status}${overdueOk ? ' ok' : ' divergente'}`)
    if (!overdueOk) fail('inadimplência não atualizou a assinatura')

    console.log('smoke-phase5-local ok')
  } finally {
    if (userId) await owner.query('DELETE FROM auth.users WHERE id = $1', [userId])
    await owner.end()
    await getPool().end()
    await getAdminPool().end()
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'falha')
  process.exit(1)
})
