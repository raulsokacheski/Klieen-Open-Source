import 'server-only'

import { existsSync } from 'fs'

const LOCAL_CHROME_CANDIDATES: Record<NodeJS.Platform, string[]> = {
  win32: [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ],
  darwin: [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ],
  linux: [
    '/usr/bin/google-chrome-stable',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ],
  aix: [],
  android: [],
  freebsd: [],
  haiku: [],
  openbsd: [],
  sunos: [],
  cygwin: [],
  netbsd: [],
}

/** Chrome/Edge local (dev) ou Chromium do sistema (Docker/Coolify). Sparticuz = fallback Linux sem browser. */
export function findLocalChromeExecutable(): string | null {
  const candidates = LOCAL_CHROME_CANDIDATES[process.platform] ?? []
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate
  }
  return null
}

export type ChromeLaunchConfig = {
  executablePath: string
  args: string[]
  defaultViewport?: { width: number; height: number }
  headless: boolean | 'shell'
}

export async function resolveChromeLaunchConfig(): Promise<ChromeLaunchConfig> {
  const fromEnv =
    process.env.CHROME_EXECUTABLE_PATH?.trim() ||
    process.env.PUPPETEER_EXECUTABLE_PATH?.trim()
  if (fromEnv && existsSync(fromEnv)) {
    return {
      executablePath: fromEnv,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
      headless: true,
    }
  }

  const local = findLocalChromeExecutable()
  if (local) {
    return {
      executablePath: local,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
      headless: true,
    }
  }

  if (process.platform !== 'linux') {
    throw new Error(
      'Chrome não encontrado neste servidor. Instale Chrome/Edge ou defina CHROME_EXECUTABLE_PATH.',
    )
  }

  const chromium = await import('@sparticuz/chromium')
  chromium.default.setGraphicsMode = false

  const remotePackUrl = process.env.CHROMIUM_EXECUTABLE_URL?.trim()
  const executablePath = remotePackUrl
    ? await chromium.default.executablePath(remotePackUrl)
    : await chromium.default.executablePath()

  return {
    executablePath,
    args: chromium.default.args,
    defaultViewport: { width: 1920, height: 1080 },
    headless: 'shell',
  }
}
