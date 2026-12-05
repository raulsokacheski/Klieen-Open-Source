/**
 * Gera capacitor.config.ts + www/index.html para o flavor informado.
 * Usage: node scripts/sync-capacitor-env.mjs <local|internal|prod>
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')

const flavor = (process.argv[2] || 'dev').toLowerCase()
if (!['local', 'dev', 'prod'].includes(flavor)) {
  console.error('Usage: node scripts/sync-capacitor-env.mjs <local|dev|prod>')
  process.exit(1)
}

function detectLanIp() {
  if (process.env.MOBILE_LOCAL_IP?.trim()) return process.env.MOBILE_LOCAL_IP.trim()
  const nets = os.networkInterfaces()
  for (const entries of Object.values(nets)) {
    if (!entries) continue
    for (const net of entries) {
      if (net.family === 'IPv4' && !net.internal) return net.address
    }
  }
  return '10.0.2.2' // emulador Android → host
}

// appId do Capacitor = namespace Java (fixo). applicationId por flavor fica no Gradle.
const CAPACITOR_APP_ID = 'br.com.klieen.app'

const detectedLanIp = detectLanIp()

const flavors = {
  local: {
    appId: CAPACITOR_APP_ID,
    appName: 'KLIEEN Local',
    defaultUrl: process.env.MOBILE_LOCAL_URL?.trim() || 'http://10.0.2.2:3000',
    cleartext: true,
    allowEnvPicker: true,
    badge: 'LOCAL',
    altUrl: process.env.MOBILE_DEV_URL?.trim() || '',
  },
  dev: {
    appId: CAPACITOR_APP_ID,
    appName: 'KLIEEN Dev',
    defaultUrl: process.env.MOBILE_DEV_URL?.trim() || 'https://dev.agenda.exemplo.com',
    cleartext: true,
    allowEnvPicker: false,
    badge: 'DEV',
  },
  prod: {
    appId: CAPACITOR_APP_ID,
    appName: 'KLIEEN',
    defaultUrl: process.env.MOBILE_PROD_URL?.trim() || 'https://agenda.exemplo.com',
    cleartext: false,
    allowEnvPicker: false,
    badge: '',
  },
}

const FLAVOR_ALLOW_HOSTS = {
  prod: ['agenda.exemplo.com'],
  dev: ['dev.agenda.exemplo.com'],
  local: ['localhost', '127.0.0.1', '10.0.2.2'],
}

const f = flavors[flavor]

const allowHosts = [...FLAVOR_ALLOW_HOSTS[flavor]]
try {
  const u = new URL(f.defaultUrl)
  if (u.hostname && !allowHosts.includes(u.hostname)) allowHosts.push(u.hostname)
} catch {
  /* ignore */
}
if (f.altUrl) {
  try {
    const u = new URL(f.altUrl)
    if (u.hostname && !allowHosts.includes(u.hostname)) allowHosts.push(u.hostname)
  } catch {
    /* ignore */
  }
}

// IP digitado no seletor Local — não dá para listar todos no sync.
if (f.allowEnvPicker && !allowHosts.includes('*')) {
  allowHosts.push('*')
}

const allowNavigationLiteral = allowHosts.map((h) => `'${h}'`).join(', ')

const configTs = `/**
 * Gerado por scripts/sync-capacitor-env.mjs (${flavor}) — ${new Date().toISOString()}
 * Não editar à mão: rode npm run sync:${flavor}
 */
import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: '${f.appId}',
  appName: '${f.appName}',
  webDir: 'www',
  server: {
    // Sem server.url: bootstrap www redireciona ao ambiente fixo do flavor.
    // allowNavigation: hosts remotos ficam no WebView (não abrem Chrome).
    androidScheme: 'https',
    cleartext: ${f.cleartext},
    allowNavigation: [${allowNavigationLiteral}],
  },
  android: {
    allowMixedContent: ${f.cleartext},
  },
  plugins: {
    SplashScreen: {
      // Mantém splash até bootstrap esconder (quando o vídeo começa a tocar).
      launchAutoHide: false,
      launchShowDuration: 8000,
      backgroundColor: '#FFFFFF',
      splashFullScreen: true,
      splashImmersive: true,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#FFFFFF',
    },
    // Android 15+ (targetSdk 35): evita barra de navegação transparente por cima do WebView.
    EdgeToEdge: {
      backgroundColor: '#FFFFFF',
    },
  },
}

export default config
`

fs.writeFileSync(path.join(root, 'capacitor.config.ts'), configTs, 'utf8')

const envMetaBase = {
  flavor,
  defaultUrl: f.defaultUrl,
  altUrl: f.altUrl || null,
  allowEnvPicker: f.allowEnvPicker,
  badge: f.badge,
  preferenceKey: 'klieen_env_url',
  localIpPrefKey: 'klieen_local_ip',
  localPortPrefKey: 'klieen_local_port',
  suggestedLocalIp: detectedLanIp,
  localEmulatorUrl: 'http://10.0.2.2:3000',
  defaultLocalPort: 3000,
}

const wwwDir = path.join(root, 'www')
fs.mkdirSync(wwwDir, { recursive: true })

const repoRoot = path.resolve(root, '..')
const brandIconSvg = path.join(repoRoot, 'public', 'brand', 'icon-klieen.svg')

// Intro splash — ic_launcher/ (canônico) ou intro_klieen.mp4 na raiz mobile/.
const introCandidates = [
  path.join(root, 'ic_launcher', 'intro_klieen.mp4'),
  path.join(root, 'intro_klieen.mp4'),
]
const introDest = path.join(wwwDir, 'intro.mp4')
let introSrc = null
for (const candidate of introCandidates) {
  if (fs.existsSync(candidate)) {
    introSrc = candidate
    break
  }
}
if (introSrc) {
  fs.copyFileSync(introSrc, introDest)
} else if (fs.existsSync(introDest)) {
  console.warn(
    `[sync-capacitor-env] intro_klieen.mp4 ausente em ic_launcher/ — mantendo www/intro.mp4 existente`,
  )
} else {
  console.warn(
    `[sync-capacitor-env] intro_klieen.mp4 ausente — abertura usa logo KLIEEN (sem vídeo)`,
  )
}
const hasIntroVideo = fs.existsSync(introDest)

const logoPngSrc = path.join(root, 'ic_launcher', 'play_store_512.png')
const logoPngDest = path.join(wwwDir, 'logo.png')
const logoSvgDest = path.join(wwwDir, 'logo.svg')
let logoFile = null
if (fs.existsSync(logoPngSrc)) {
  fs.copyFileSync(logoPngSrc, logoPngDest)
  logoFile = 'logo.png'
} else if (fs.existsSync(brandIconSvg)) {
  fs.copyFileSync(brandIconSvg, logoSvgDest)
  logoFile = 'logo.svg'
  console.log('[sync-capacitor-env] logo: public/brand/icon-klieen.svg → www/logo.svg')
} else if (fs.existsSync(logoPngDest)) {
  logoFile = 'logo.png'
} else if (fs.existsSync(logoSvgDest)) {
  logoFile = 'logo.svg'
} else {
  console.warn(`[sync-capacitor-env] logo KLIEEN não encontrado — verifique public/brand/icon-klieen.svg`)
  logoFile = 'logo.svg'
}

const envMeta = {
  ...envMetaBase,
  hasIntroVideo,
  logoFile,
  logoHoldMs: 1800,
}

const pickerBlock = f.allowEnvPicker
  ? `<div id="picker" class="btns">
    <h1>Ambiente</h1>
    <p>Produção, Dev ou PC na rede (IP do npm run dev).</p>
    <button type="button" class="primary" id="btnProd">Produção</button>
    <button type="button" class="ghost" id="btnDev">Dev</button>
    <div id="localPanel" class="local-panel">
      <p class="local-label">Local — IP do seu PC</p>
      <div class="local-row">
        <input type="text" id="localIp" inputmode="decimal" placeholder="${detectedLanIp}" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="IPv4 do PC" />
        <span class="local-sep" aria-hidden="true">:</span>
        <input type="text" id="localPort" inputmode="numeric" value="3000" aria-label="Porta" />
      </div>
      <button type="button" class="primary" id="btnLocalConnect">Conectar</button>
      <button type="button" class="ghost" id="btnLocalEmu">Emulador (10.0.2.2)</button>
    </div>
  </div>`
  : ''

const indexHtml = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>${f.appName}</title>
  <style>
    :root {
      color-scheme: light;
      --brand: #005061;
      --brand-soft: #e6f3f5;
      --ink: #0f172a;
      --muted: #64748b;
      --line: #e2e8f0;
      --bg: #ffffff;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0; min-height: 100dvh;
      font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
      background: var(--bg); color: var(--ink);
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      padding: 1.5rem; text-align: center;
    }
    #intro {
      position: fixed; inset: 0; z-index: 20;
      background: #fff;
      display: flex; align-items: center; justify-content: center;
    }
    #intro[hidden] { display: none !important; }
    #introMark {
      position: absolute;
      width: min(42vw, 168px);
      height: auto;
      z-index: 1;
      pointer-events: none;
      opacity: 1;
    }
    #intro.playing #introMark { opacity: 0; }
    #intro video {
      position: absolute; inset: 0;
      width: 100%; height: 100%;
      object-fit: contain;
      background: transparent;
      opacity: 0;
      z-index: 2;
    }
    #intro.playing video { opacity: 1; }
    .badge {
      position: fixed; top: env(safe-area-inset-top, 12px); right: 12px; z-index: 10;
      font-size: 10px; font-weight: 800; letter-spacing: .08em; color: var(--brand);
      background: var(--brand-soft); padding: 4px 8px; border-radius: 6px;
    }
    h1 {
      font-size: 1.65rem; margin: 0 0 .5rem; letter-spacing: -0.02em;
      color: var(--brand); font-weight: 800;
    }
    p { color: var(--muted); font-size: .9rem; margin: 0 0 1.25rem; max-width: 20rem; line-height: 1.45; }
    .btns { display: flex; flex-direction: column; gap: .75rem; width: min(100%, 280px); }
    button {
      min-height: 48px; border: 0; border-radius: 14px; font-weight: 700; font-size: .95rem;
      cursor: pointer; padding: .75rem 1rem;
      transition: transform .12s ease, box-shadow .12s ease, background .12s ease;
    }
    button:active { transform: scale(0.98); }
    .primary {
      background: var(--brand); color: #fff;
      box-shadow: 0 8px 20px rgba(0, 80, 97, 0.18);
    }
    .ghost {
      background: #fff; color: var(--brand);
      border: 1px solid var(--line);
    }
    #picker { display: none; flex-direction: column; align-items: center; }
    #picker.open { display: flex; }
    .local-panel {
      width: min(100%, 280px);
      margin-top: .25rem;
      padding: .85rem .9rem 1rem;
      border: 1px solid var(--line);
      border-radius: 14px;
      background: #f8fafc;
      text-align: left;
    }
    .local-label {
      margin: 0 0 .65rem;
      font-size: .8rem;
      font-weight: 700;
      color: var(--ink);
      text-align: center;
    }
    .local-row {
      display: flex;
      align-items: center;
      gap: .35rem;
      margin-bottom: .65rem;
    }
    .local-row input {
      min-height: 44px;
      border: 1px solid var(--line);
      border-radius: 10px;
      padding: .5rem .65rem;
      font-size: 16px;
      color: var(--ink);
      background: #fff;
    }
    #localIp { flex: 1; min-width: 0; }
    #localPort { width: 4.5rem; text-align: center; }
    .local-sep { color: var(--muted); font-weight: 700; }
    .local-panel button { width: 100%; }
    .local-panel button + button { margin-top: .5rem; }
    #status { font-size: .75rem; color: var(--muted); margin-top: 1rem; max-width: 20rem; word-break: break-all; }
    #bootMsg { color: var(--muted); }
  </style>
</head>
<body>
  <div id="intro" aria-hidden="true">
    <img id="introMark" src="./${logoFile}" alt="KLIEEN" width="168" height="168" decoding="async" />
    ${hasIntroVideo ? '<video id="introVideo" src="./intro.mp4" muted playsinline preload="auto"></video>' : ''}
  </div>
  ${f.badge ? `<div class="badge">${f.badge}</div>` : ''}
  <div id="boot">
    <h1>KLIEEN</h1>
    <p id="bootMsg">Abrindo…</p>
  </div>
  ${pickerBlock}
  <div id="status"></div>
  <script>
    window.__KLIEEN_ENV__ = ${JSON.stringify(envMeta)};
  </script>
  <script src="./bootstrap.js"></script>
</body>
</html>
`

fs.writeFileSync(path.join(wwwDir, 'index.html'), indexHtml, 'utf8')

const bootstrapSrc = path.join(__dirname, 'bootstrap.js')
fs.copyFileSync(bootstrapSrc, path.join(wwwDir, 'bootstrap.js'))

console.log(
  `[sync-capacitor-env] flavor=${flavor} appId=${f.appId} defaultUrl=${f.defaultUrl} intro=${path.basename(introDest)}`,
)
