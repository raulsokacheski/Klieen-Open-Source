const { loadEnvConfig } = require('@next/env')

loadEnvConfig(process.cwd())
const k = process.env.ASAAS_API_KEY ?? ''
console.log(
  JSON.stringify({
    len: k.length,
    startsWithDollar: k.startsWith('$'),
    preview: k.slice(0, 15),
    url: process.env.ASAAS_API_URL ?? null,
  }),
)
