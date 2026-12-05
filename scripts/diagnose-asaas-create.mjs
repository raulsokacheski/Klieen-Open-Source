import fs from 'node:fs'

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

const key = env.ASAAS_API_KEY?.trim()
const base = env.ASAAS_API_URL?.replace(/\/$/, '')
const customerId = env.ASAAS_CUSTOMER_ID?.trim()
const businessId = env.ASAAS_BUSINESS_ID?.trim()
if (!key || !base || !customerId || !businessId) {
  console.error('Defina ASAAS_API_KEY, ASAAS_API_URL, ASAAS_CUSTOMER_ID e ASAAS_BUSINESS_ID no .env.')
  process.exit(1)
}
const nextDue = new Date()
nextDue.setDate(nextDue.getDate() + 1)
const dueStr = nextDue.toISOString().slice(0, 10)

async function tryCreate(label, body) {
  const res = await fetch(`${base}/subscriptions`, {
    method: 'POST',
    headers: { access_token: key, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const text = await res.text()
  console.log(`\n=== ${label} (${res.status}) ===`)
  console.log(text.slice(0, 800))
}

await tryCreate('basico 39.9', {
  customer: customerId,
  billingType: 'UNDEFINED',
  value: 39.9,
  nextDueDate: dueStr,
  cycle: 'MONTHLY',
  description: 'KLIEEN Básico — Clínica Exemplo',
  externalReference: `${businessId}|basico`,
})

await tryCreate('pro com desconto 20%', {
  customer: customerId,
  billingType: 'UNDEFINED',
  value: 59.9,
  nextDueDate: dueStr,
  cycle: 'MONTHLY',
  description: 'KLIEEN Pro — Clínica Exemplo (20% 1º mês)',
  externalReference: `${businessId}|pro`,
  discount: { value: 20, dueDateLimitDays: 0, type: 'PERCENTAGE' },
})

await tryCreate('pro sem desconto (nova ref)', {
  customer: customerId,
  billingType: 'UNDEFINED',
  value: 59.9,
  nextDueDate: dueStr,
  cycle: 'MONTHLY',
  description: 'KLIEEN Pro — Clínica Exemplo',
  externalReference: `${businessId}|pro`,
})
