/**
 * Simula checkout Asaas + webhook local (Postgres local).
 * node scripts/simulate-asaas-checkout.mjs [businessId] [planSlug]
 *
 * Neste sandbox o padrão é não chamar Asaas real sem pedido explícito.
 */
import fs from 'node:fs'
import path from 'node:path'
import pg from 'pg'

function loadEnv() {
  const env = {}
  for (const line of fs.readFileSync(path.join(process.cwd(), '.env'), 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq === -1) continue
    const key = trimmed.slice(0, eq).trim()
    let val = trimmed.slice(eq + 1).trim()
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1)
    }
    env[key] = val
  }
  return env
}

const env = loadEnv()
const apiKey = env.ASAAS_API_KEY?.trim()
const baseUrl = (env.ASAAS_API_URL?.trim() || 'https://api-sandbox.asaas.com/v3').replace(/\/$/, '')
const webhookToken = env.ASAAS_WEBHOOK_TOKEN?.trim()
const appUrl = (env.NEXT_PUBLIC_APP_URL?.trim() || 'http://localhost:3000').replace(/\/$/, '')
const planSlug = process.argv[3] || 'pro'
const databaseUrl = env.DATABASE_URL || env.DATABASE_ADMIN_URL

if (!apiKey || !databaseUrl) {
  console.error('Faltam ASAAS_API_KEY ou DATABASE_URL no .env')
  process.exit(1)
}
if (databaseUrl.includes('supabase.co') || databaseUrl.includes('supabase.com')) {
  console.error('DATABASE_URL não pode apontar para Supabase Cloud neste sandbox.')
  process.exit(1)
}

const pool = new pg.Pool({ connectionString: databaseUrl })

async function asaasFetch(urlPath, init) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      access_token: apiKey,
      ...(init?.headers ?? {}),
    },
  })
  const text = await res.text()
  let body
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = { raw: text.slice(0, 500) }
  }
  return { ok: res.ok, status: res.status, body }
}

function digitsOnly(s) {
  return String(s ?? '').replace(/\D/g, '')
}

async function resolveBusiness(businessIdArg) {
  if (businessIdArg) {
    const { rows } = await pool.query(
      `SELECT id, name, cnpj, user_id FROM businesses WHERE id = $1 LIMIT 1`,
      [businessIdArg],
    )
    if (!rows[0]) throw new Error(`Negócio ${businessIdArg} não encontrado`)
    return rows[0]
  }

  const { rows } = await pool.query(
    `SELECT id, name, cnpj, user_id
       FROM businesses
      WHERE cnpj IS NOT NULL AND cnpj <> ''
      LIMIT 5`,
  )
  const withTax = rows.find((b) => digitsOnly(b.cnpj).length >= 11)
  if (!withTax) throw new Error('Nenhum negócio com CPF/CNPJ. Passe businessId como argumento.')
  return withTax
}

async function getOwnerEmail(userId) {
  const { rows } = await pool.query(`SELECT email FROM auth.users WHERE id = $1 LIMIT 1`, [userId])
  return rows[0]?.email ?? 'sandbox@klieen.test'
}

const businessIdArg = process.argv[2]

console.log('=== 1) Negócio ===')
const business = await resolveBusiness(businessIdArg)
const taxDigits = digitsOnly(business.cnpj)
const email = await getOwnerEmail(business.user_id)
console.log({
  businessId: business.id,
  name: business.name,
  taxId: `${taxDigits.slice(0, 3)}*** (${taxDigits.length} dígitos)`,
  email,
  planSlug,
})

const externalReference = `${business.id}|${planSlug}`

console.log('\n=== 2) Cliente Asaas ===')
let customerId = null
const { rows: subRows } = await pool.query(
  `SELECT bs.asaas_customer_id, bs.asaas_subscription_id, sp.slug AS plan_slug
     FROM business_subscriptions bs
     LEFT JOIN subscription_plans sp ON sp.id = bs.plan_id
    WHERE bs.business_id = $1
    LIMIT 1`,
  [business.id],
)
const subRow = subRows[0] ?? null

if (subRow?.asaas_customer_id) {
  customerId = subRow.asaas_customer_id
  console.log({ reusedCustomerId: customerId })
} else {
  const created = await asaasFetch('/customers', {
    method: 'POST',
    body: JSON.stringify({
      name: business.name,
      email,
      cpfCnpj: taxDigits,
      externalReference: business.id,
      notificationDisabled: true,
    }),
  })
  if (!created.ok) {
    console.error('Falha ao criar cliente:', created.status, JSON.stringify(created.body, null, 2))
    await pool.end()
    process.exit(1)
  }
  customerId = created.body.id
  console.log({ createdCustomerId: customerId })
  await pool.query(
    `UPDATE business_subscriptions SET asaas_customer_id = $1 WHERE business_id = $2`,
    [customerId, business.id],
  )
}

console.log('\n=== 3) Assinatura Asaas ===')
const planPrices = { basico: 39.9, pro: 59.9, clinica: 99.9, apoiador: 259.9 }
const value = planPrices[planSlug] ?? 59.9
const nextDue = new Date()
nextDue.setDate(nextDue.getDate() + 1)

const subscription = await asaasFetch('/subscriptions', {
  method: 'POST',
  body: JSON.stringify({
    customer: customerId,
    billingType: 'UNDEFINED',
    value,
    nextDueDate: nextDue.toISOString().slice(0, 10),
    cycle: 'MONTHLY',
    description: `KLIEEN ${planSlug} — ${business.name} (simulação)`,
    externalReference,
  }),
})

if (!subscription.ok) {
  console.error('Falha ao criar assinatura:', subscription.status, JSON.stringify(subscription.body, null, 2))
  await pool.end()
  process.exit(1)
}

const subscriptionId = subscription.body.id
console.log({
  subscriptionId,
  invoiceUrl: subscription.body.invoiceUrl ?? null,
  externalReference,
})

await pool.query(
  `UPDATE business_subscriptions SET asaas_subscription_id = $1 WHERE business_id = $2`,
  [subscriptionId, business.id],
)

const payments = await asaasFetch(`/subscriptions/${subscriptionId}/payments?limit=1`)
const paymentId = payments.body?.data?.[0]?.id ?? null
console.log({ firstPaymentId: paymentId })

console.log('\n=== 4) Plano antes do webhook ===')
const { rows: beforeRows } = await pool.query(
  `SELECT bs.plan_id, bs.expires_at, bs.notes, sp.slug AS plan_slug
     FROM business_subscriptions bs
     LEFT JOIN subscription_plans sp ON sp.id = bs.plan_id
    WHERE bs.business_id = $1
    LIMIT 1`,
  [business.id],
)
const before = beforeRows[0] ?? null
console.log({
  planSlug: before?.plan_slug,
  expiresAt: before?.expires_at,
  notes: before?.notes,
})

console.log('\n=== 5) Webhook simulado (PAYMENT_CONFIRMED) ===')
const webhookPayload = {
  event: 'PAYMENT_CONFIRMED',
  payment: {
    id: paymentId ?? `pay_sim_${Date.now()}`,
    subscription: subscriptionId,
    customer: customerId,
    status: 'CONFIRMED',
    externalReference,
  },
}

const whRes = await fetch(`${appUrl}/api/webhooks/asaas`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'asaas-access-token': webhookToken ?? '',
  },
  body: JSON.stringify(webhookPayload),
})
const whText = await whRes.text()
let whBody
try {
  whBody = whText ? JSON.parse(whText) : null
} catch {
  whBody = whText.slice(0, 300)
}
console.log({ webhookStatus: whRes.status, webhookBody: whBody })

console.log('\n=== 6) Plano depois do webhook ===')
const { rows: afterRows } = await pool.query(
  `SELECT bs.plan_id, bs.expires_at, bs.notes, bs.asaas_customer_id, bs.asaas_subscription_id,
          sp.slug AS plan_slug
     FROM business_subscriptions bs
     LEFT JOIN subscription_plans sp ON sp.id = bs.plan_id
    WHERE bs.business_id = $1
    LIMIT 1`,
  [business.id],
)
const after = afterRows[0] ?? null
console.log({
  planSlug: after?.plan_slug,
  expiresAt: after?.expires_at,
  notes: after?.notes,
  asaasCustomerId: after?.asaas_customer_id,
  asaasSubscriptionId: after?.asaas_subscription_id,
})

await pool.end()

const ok = whRes.ok && after?.plan_slug === planSlug
console.log(`\n${ok ? '✅ Simulação concluída — plano atualizado para ' + planSlug : '❌ Algo falhou — veja logs acima'}`)
process.exit(ok ? 0 : 1)
