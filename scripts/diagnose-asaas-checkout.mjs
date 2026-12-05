/**
 * Diagnóstico Asaas + assinatura no Postgres local.
 * node scripts/diagnose-asaas-checkout.mjs [businessId]
 */
import fs from 'node:fs'
import pg from 'pg'

const businessId = process.argv[2]?.trim()
if (!businessId) {
  console.error('Informe o businessId: node scripts/diagnose-asaas-checkout.mjs <businessId>')
  process.exit(1)
}

const env = {}
for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
  const t = line.trim()
  if (!t || t.startsWith('#')) continue
  const eq = t.indexOf('=')
  if (eq === -1) continue
  let v = t.slice(eq + 1).trim()
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
  env[t.slice(0, eq).trim()] = v
}

const databaseUrl = env.DATABASE_URL || env.DATABASE_ADMIN_URL
if (!databaseUrl) {
  console.error('Falta DATABASE_URL (ou DATABASE_ADMIN_URL) no .env')
  process.exit(1)
}
if (databaseUrl.includes('supabase.co') || databaseUrl.includes('supabase.com')) {
  console.error('DATABASE_URL não pode apontar para Supabase Cloud neste sandbox.')
  process.exit(1)
}

const key = env.ASAAS_API_KEY?.trim()
const base = env.ASAAS_API_URL?.replace(/\/$/, '')
const pool = new pg.Pool({ connectionString: databaseUrl })

const { rows } = await pool.query(
  `SELECT bs.asaas_customer_id, bs.asaas_subscription_id, sp.slug AS plan_slug
     FROM business_subscriptions bs
     LEFT JOIN subscription_plans sp ON sp.id = bs.plan_id
    WHERE bs.business_id = $1
    LIMIT 1`,
  [businessId],
)
const sub = rows[0] ?? null
console.log('DB subscription:', JSON.stringify(sub, null, 2))

async function asaas(path, init) {
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: { access_token: key, 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  })
  const text = await res.text()
  let body
  try {
    body = JSON.parse(text)
  } catch {
    body = text
  }
  return { status: res.status, body }
}

if (sub?.asaas_subscription_id) {
  const subDetail = await asaas(`/subscriptions/${sub.asaas_subscription_id}`)
  console.log('\nExisting subscription:', JSON.stringify(subDetail, null, 2))
  const payments = await asaas(`/subscriptions/${sub.asaas_subscription_id}/payments?limit=5`)
  console.log('\nPayments:', JSON.stringify(payments, null, 2))
}

const nextDue = new Date()
nextDue.setDate(nextDue.getDate() + 1)
const pending = await asaas(`/subscriptions/sub_q0cnhja9idq92oea/payments?limit=10&status=PENDING`)
console.log('\nPending payments filter:', JSON.stringify(pending, null, 2))

const create = await asaas('/subscriptions', {
  method: 'POST',
  body: JSON.stringify({
    customer: sub?.asaas_customer_id,
    billingType: 'UNDEFINED',
    value: 59.9,
    nextDueDate: nextDue.toISOString().slice(0, 10),
    cycle: 'MONTHLY',
    description: 'KLIEEN Pro — test duplicate',
    externalReference: `${businessId}|pro`,
  }),
})
console.log('\nTry create subscription (duplicate):', JSON.stringify(create, null, 2))

await pool.end()
