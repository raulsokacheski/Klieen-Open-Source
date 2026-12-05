import fs from 'node:fs'
import path from 'node:path'

const DEFAULT_DISCORD_WEBHOOK_URL = ''

function parseDotEnv(content) {
  const out = {}

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue

    const withoutExport = line.startsWith('export ') ? line.slice(7).trim() : line
    const eqIndex = withoutExport.indexOf('=')
    if (eqIndex <= 0) continue

    const key = withoutExport.slice(0, eqIndex).trim()
    let value = withoutExport.slice(eqIndex + 1).trim()

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }

    out[key] = value
  }

  return out
}

function loadEnvFiles() {
  const root = process.cwd()
  const envPaths = [
    path.resolve(root, '.env'),
    path.resolve(root, '.env.local'),
  ]

  for (const envPath of envPaths) {
    if (!fs.existsSync(envPath)) continue
    const content = fs.readFileSync(envPath, 'utf8')
    const parsed = parseDotEnv(content)

    for (const [key, value] of Object.entries(parsed)) {
      if (!process.env[key]) {
        process.env[key] = value
      }
    }
  }
}

function readPackageMeta() {
  try {
    const packagePath = path.resolve(process.cwd(), 'package.json')
    const packageRaw = fs.readFileSync(packagePath, 'utf8')
    const pkg = JSON.parse(packageRaw)
    return {
      name: pkg.name ?? 'agenda-app',
      version: pkg.version ?? '0.0.0',
      subVersion: pkg.sub_version ?? '-',
      versionType: pkg.version_type ?? '-',
      buildDate: pkg.version_build_date ?? new Date().toISOString(),
    }
  } catch {
    return {
      name: 'agenda-app',
      version: '0.0.0',
      subVersion: '-',
      versionType: '-',
      buildDate: new Date().toISOString(),
    }
  }
}

function parseCliArgs(argv) {
  const args = {
    title: 'Web App Update',
    summary: '',
    added: [],
    updated: [],
    removed: [],
    dryRun: false,
    url: process.env.DISCORD_CHANGELOG_WEBHOOK_URL ?? DEFAULT_DISCORD_WEBHOOK_URL,
  }

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]

    if (token === '--dry-run') {
      args.dryRun = true
      continue
    }

    const next = argv[i + 1]
    if (!next || next.startsWith('--')) continue

    if (token === '--title') {
      args.title = next
      i += 1
      continue
    }

    if (token === '--summary') {
      args.summary = next
      i += 1
      continue
    }

    if (token === '--added') {
      args.added.push(next)
      i += 1
      continue
    }

    if (token === '--updated') {
      args.updated.push(next)
      i += 1
      continue
    }

    if (token === '--removed') {
      args.removed.push(next)
      i += 1
      continue
    }

    if (token === '--url') {
      args.url = next
      i += 1
      continue
    }
  }

  return args
}

function asBulletLines(lines) {
  if (lines.length === 0) return '*No items*'
  return lines.map((line) => `• ${line}`).join('\n').slice(0, 1024)
}

function asIsoDate(value) {
  const dt = new Date(value)
  if (Number.isNaN(dt.getTime())) return new Date().toISOString()
  return dt.toISOString()
}

async function main() {
  loadEnvFiles()
  const args = parseCliArgs(process.argv.slice(2))

  if (!args.url) {
    console.error('Missing Discord webhook URL. Set DISCORD_CHANGELOG_WEBHOOK_URL or pass --url.')
    process.exit(1)
  }

  if (!args.summary.trim()) {
    console.error('Missing --summary. Provide a short summary of what changed.')
    process.exit(1)
  }

  const meta = readPackageMeta()
  const payload = {
    username: 'KLIEEN Release Bot',
    avatar_url: 'https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/1f4e2.svg',
    content: 'New web app update is available.',
    embeds: [
      {
        title: `✨ ${args.title}`,
        description: args.summary.slice(0, 4096),
        color: 0x1f8b4c,
        fields: [
          {
            name: 'Added',
            value: asBulletLines(args.added),
            inline: false,
          },
          {
            name: 'Updated',
            value: asBulletLines(args.updated),
            inline: false,
          },
          {
            name: 'Removed',
            value: asBulletLines(args.removed),
            inline: false,
          },
          {
            name: 'Version',
            value: `${meta.version} (${meta.versionType}/${meta.subVersion})`,
            inline: true,
          },
          {
            name: 'Service',
            value: meta.name,
            inline: true,
          },
        ],
        footer: {
          text: `Build date: ${new Date(meta.buildDate).toLocaleString('pt-BR')}`,
        },
        timestamp: asIsoDate(meta.buildDate),
      },
    ],
  }

  if (args.dryRun) {
    console.log('Dry run enabled. Payload generated successfully.')
    console.log(`Webhook host: ${new URL(args.url).host}`)
    return
  }

  const response = await fetch(args.url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })

  if (!response.ok) {
    const body = await response.text()
    console.error(`Discord webhook failed (${response.status}): ${body}`)
    process.exit(1)
  }

  console.log('Discord webhook sent successfully.')
}

main().catch((error) => {
  console.error('Unexpected failure while sending Discord webhook:', error)
  process.exit(1)
})