;(function () {
const {
  APP_COLOR_GROUPS,
  LANDING_PALETTES,
  TYPOGRAPHY,
  SHADOWS,
  RADIUS_SPACING,
  COMPONENTS,
  GRADIENTS,
} = window.KLIEEN_TOKENS

const $ = (sel, root = document) => root.querySelector(sel)
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)]

let toastTimer = null

function isDark() {
  return document.documentElement.classList.contains('dark')
}

function getHex(token) {
  return isDark() ? token.dark : token.light
}

function contrastText(hex) {
  const h = hex.replace('#', '')
  const r = parseInt(h.slice(0, 2), 16)
  const g = parseInt(h.slice(2, 4), 16)
  const b = parseInt(h.slice(4, 6), 16)
  const yiq = (r * 299 + g * 587 + b * 114) / 1000
  return yiq >= 140 ? '#191c1f' : '#ffffff'
}

function showToast(message) {
  const el = $('#kit-toast')
  if (!el) return
  el.textContent = message
  el.classList.add('is-visible')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2200)
}

async function copyText(text, label = 'Copiado!') {
  try {
    await navigator.clipboard.writeText(text)
    showToast(label)
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.left = '-9999px'
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    ta.remove()
    showToast(label)
  }
}

function buildCssBlock(mode) {
  const dark = mode === 'dark'
  const lines = [dark ? '.dark {' : ':root {']
  for (const group of APP_COLOR_GROUPS) {
    for (const t of group.tokens) {
      const hex = dark ? t.dark : t.light
      lines.push(`  ${t.cssVar}: ${hex};`)
    }
  }
  lines.push('}')
  return lines.join('\n')
}

function renderColorGroups() {
  const container = $('#color-groups')
  if (!container) return
  container.innerHTML = ''

  for (const group of APP_COLOR_GROUPS) {
    const section = document.createElement('div')
    section.dataset.group = group.id

    const title = document.createElement('h3')
    title.className = 'kit-subsection-title'
    title.textContent = group.label
    section.appendChild(title)

    const grid = document.createElement('div')
    grid.className = 'kit-swatch-grid'

    for (const token of group.tokens) {
      grid.appendChild(createSwatch(token))
    }

    section.appendChild(grid)
    container.appendChild(section)
  }
}

function createSwatch(token) {
  const hex = getHex(token)
  const textColor = contrastText(hex)

  const card = document.createElement('article')
  card.className = 'kit-swatch'
  card.dataset.token = token.name
  card.dataset.search = `${token.name} ${token.cssVar} ${token.light} ${token.dark} ${token.tailwindBg} ${token.tailwindText}`.toLowerCase()

  const preview = document.createElement('div')
  preview.className = 'kit-swatch-preview'
  preview.style.background = hex
  preview.style.color = textColor
  preview.textContent = token.name
  preview.title = 'Clique para copiar hex'
  preview.addEventListener('click', () => copyText(hex, `Hex ${hex} copiado`))

  const body = document.createElement('div')
  body.className = 'kit-swatch-body'

  const name = document.createElement('p')
  name.className = 'kit-swatch-name'
  name.textContent = token.cssVar

  const hexEl = document.createElement('p')
  hexEl.className = 'kit-swatch-hex'
  hexEl.dataset.hexDisplay = 'true'
  hexEl.textContent = hex

  const actions = document.createElement('div')
  actions.className = 'kit-swatch-actions'

  actions.appendChild(copyBtn('Hex', () => hex))
  actions.appendChild(copyBtn('Var', () => token.cssVar))
  actions.appendChild(copyBtn('TW bg', () => token.tailwindBg))
  actions.appendChild(copyBtn('TW text', () => token.tailwindText))

  body.append(name, hexEl, actions)
  card.append(preview, body)
  return card
}

function copyBtn(label, getValue) {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'kit-btn kit-btn-sm'
  btn.textContent = label
  btn.addEventListener('click', (e) => {
    e.stopPropagation()
    copyText(getValue(), `${label} copiado`)
  })
  return btn
}

function updateSwatchHexDisplays() {
  $$('[data-hex-display]').forEach((el) => {
    const card = el.closest('.kit-swatch')
    if (!card) return
    const name = card.dataset.token
    for (const group of APP_COLOR_GROUPS) {
      const token = group.tokens.find((t) => t.name === name)
      if (token) {
        el.textContent = getHex(token)
        const preview = card.querySelector('.kit-swatch-preview')
        if (preview) {
          const hex = getHex(token)
          preview.style.background = hex
          preview.style.color = contrastText(hex)
        }
        break
      }
    }
  })
}

function renderShadows() {
  const container = $('#shadow-demos')
  if (!container) return

  for (const shadow of SHADOWS) {
    const wrap = document.createElement('div')
    wrap.style.marginBottom = '1rem'

    const demo = document.createElement('div')
    demo.className = 'kit-shadow-demo'
    demo.dataset.shadowId = shadow.id
    demo.style.boxShadow = isDark() ? shadow.dark : shadow.light
    demo.textContent = shadow.label

    const meta = document.createElement('p')
    meta.className = 'kit-type-meta'
    meta.textContent = shadow.className

    const btn = copyBtn('Copiar', () => (isDark() ? shadow.dark : shadow.light))
    wrap.append(demo, meta, btn)
    container.appendChild(wrap)
  }
}

function updateShadowDemos() {
  for (const shadow of SHADOWS) {
    const demo = document.querySelector(`[data-shadow-id="${shadow.id}"]`)
    if (demo) demo.style.boxShadow = isDark() ? shadow.dark : shadow.light
  }
}

function renderTypography() {
  const appEl = $('#typography-app')
  const landingEl = $('#typography-landing')

  if (appEl) {
    for (const sample of TYPOGRAPHY.app.samples) {
      appEl.appendChild(createTypeSample(sample, 'app'))
    }
  }

  if (landingEl) {
    const block = document.createElement('div')
    block.className = 'lp-root-preview lp-preview-block'
    block.style.setProperty('--lp-primary', '#005061')
    block.style.setProperty('--lp-muted', '#5b6f76')
    block.style.background = '#f3fafb'
    block.style.color = '#0c2027'
    block.innerHTML = `
      <span class="lp-kicker" style="color:#005061;background:color-mix(in srgb,#005061 12%,transparent)">Agende online</span>
      <h2 class="lp-title">Consulta optométrica</h2>
      <p style="color:#5b6f76;font-size:1rem;line-height:1.7;margin:0.5rem 0 0">Texto de apoio com Inter — line-height 1.7.</p>
    `
    landingEl.appendChild(block)

    for (const sample of TYPOGRAPHY.landing.samples) {
      landingEl.appendChild(createTypeSample(sample, 'landing'))
    }
  }
}

function createTypeSample(sample, kind) {
  const wrap = document.createElement('div')
  wrap.className = 'kit-type-sample'

  const label = document.createElement('div')
  label.style.fontSize = '11px'
  label.style.fontWeight = '700'
  label.style.marginBottom = '0.5rem'
  label.style.color = 'var(--outline)'
  label.textContent = sample.label

  const preview = document.createElement('div')
  if (kind === 'app') {
    const map = {
      kicker: 'type-kicker',
      label: 'type-label',
      body: 'type-body',
      title: 'type-title',
      kpi: 'type-kpi',
    }
    preview.className = map[sample.id] || 'type-body'
    preview.textContent =
      sample.id === 'kpi' ? '1.284' : sample.id === 'title' ? 'Dashboard' : sample.label
  } else {
    preview.style.cssText = sample.css
    preview.textContent = sample.label
  }

  const meta = document.createElement('p')
  meta.className = 'kit-type-meta'
  meta.textContent = sample.classes || sample.css

  const btn = copyBtn('Copiar classes/CSS', () => sample.classes || sample.css)
  wrap.append(label, preview, meta, btn)
  return wrap
}

function renderRadiusTable() {
  const tbody = $('#radius-table tbody')
  if (!tbody) return

  for (const row of RADIUS_SPACING) {
    const tr = document.createElement('tr')
    const isRadius = row.token.startsWith('rounded')
    tr.innerHTML = `
      <td><code>${row.token}</code></td>
      <td>${row.px}</td>
      <td>${row.usage}</td>
      <td>${isRadius ? `<div class="kit-radius-demo" style="border-radius:${row.px}"></div>` : '—'}</td>
    `
    tbody.appendChild(tr)
  }
}

const COMPONENT_DOM = {
  buttonPrimary: () => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'cmp-btn-primary'
    b.textContent = 'Salvar'
    return b
  },
  buttonGradient: () => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'cmp-btn-gradient gradient-primary text-on-primary'
    b.textContent = 'Agendar consulta'
    return b
  },
  buttonOutline: () => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'cmp-btn-outline'
    b.textContent = 'Cancelar'
    return b
  },
  buttonOutlinePrimary: () => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'cmp-btn-outline-primary'
    b.textContent = 'Editar'
    return b
  },
  buttonDestructive: () => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'cmp-btn-destructive'
    b.textContent = 'Excluir'
    return b
  },
  buttonGhostDanger: () => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'cmp-btn-ghost-danger'
    b.textContent = 'Remover'
    return b
  },
  input: () => {
    const wrap = document.createElement('div')
    const label = document.createElement('label')
    label.className = 'cmp-label'
    label.textContent = 'Nome completo'
    const input = document.createElement('input')
    input.type = 'text'
    input.className = 'cmp-input'
    input.placeholder = 'Digite seu nome'
    wrap.append(label, input)
    return wrap
  },
  inputLabel: () => {
    const label = document.createElement('span')
    label.className = 'cmp-label'
    label.textContent = 'Campo obrigatório'
    return label
  },
  cardPrimary: () => {
    const c = document.createElement('div')
    c.className = 'cmp-card-primary'
    c.innerHTML = '<strong>Card primary</strong><p style="margin:0.35rem 0 0;font-size:13px;color:var(--on-surface-variant)">rounded-3xl + shadow-ambient</p>'
    return c
  },
  cardSecondary: () => {
    const c = document.createElement('div')
    c.className = 'cmp-card-secondary'
    c.innerHTML = '<strong>Card secondary</strong><p style="margin:0.35rem 0 0;font-size:13px;color:var(--on-surface-variant)">rounded-2xl bg-surface-container-low</p>'
    return c
  },
  cardInline: () => {
    const c = document.createElement('div')
    c.className = 'cmp-card-inline'
    c.innerHTML = '<strong>Card inline</strong><p style="margin:0.35rem 0 0;font-size:13px;color:var(--on-surface-variant)">Borda outline-variant</p>'
    return c
  },
  chipSuccess: () => chipEl('success', 'Ativo'),
  chipWarning: () => chipEl('warning', 'Pendente'),
  chipNeutral: () => chipEl('neutral', 'Rascunho'),
  chipDanger: () => chipEl('danger', 'Erro'),
}

function chipEl(tone, label) {
  const span = document.createElement('span')
  span.className = `cmp-chip cmp-chip-${tone}`
  span.innerHTML = `<span class="cmp-chip-dot"></span>${label}`
  return span
}

function renderComponents() {
  const container = $('#component-playground')
  if (!container) return

  for (const [key, def] of Object.entries(COMPONENTS)) {
    const item = document.createElement('div')
    item.className = 'kit-play-item'

    const label = document.createElement('p')
    label.className = 'kit-play-label'
    label.textContent = def.label

    const preview = document.createElement('div')
    preview.className = 'kit-play-preview'
    const factory = COMPONENT_DOM[key]
    if (factory) preview.appendChild(factory())

    const code = document.createElement('pre')
    code.className = 'kit-play-code'
    code.textContent = def.tailwind

    const actions = document.createElement('div')
    actions.className = 'kit-swatch-actions'
    actions.appendChild(copyBtn('Tailwind', () => def.tailwind))
    actions.appendChild(copyBtn('CSS', () => def.css))

    item.append(label, preview, code, actions)
    container.appendChild(item)
  }
}

function renderLandingPalettes() {
  const container = $('#landing-palettes')
  if (!container) return

  const lpKeys = [
    { key: 'primary', label: 'primary' },
    { key: 'primaryDark', label: 'primaryDark' },
    { key: 'accent', label: 'accent' },
    { key: 'surface', label: 'surface' },
    { key: 'surfaceAlt', label: 'surfaceAlt' },
    { key: 'onSurface', label: 'onSurface' },
    { key: 'muted', label: 'muted' },
  ]

  for (const palette of LANDING_PALETTES) {
    const card = document.createElement('div')
    card.className = 'lp-palette-card'
    card.dataset.search = `${palette.id} ${palette.label} ${Object.values(palette).join(' ')}`.toLowerCase()

    const name = document.createElement('p')
    name.className = 'lp-palette-name'
    name.textContent = palette.label

    const row = document.createElement('div')
    row.className = 'lp-swatch-row'

    for (const { key, label } of lpKeys) {
      const sw = document.createElement('div')
      sw.className = 'lp-mini-swatch'
      sw.style.background = palette[key]
      sw.title = `${label}: ${palette[key]}`
      sw.addEventListener('click', () => copyText(palette[key], `${label} copiado`))
      row.appendChild(sw)
    }

    const preview = document.createElement('div')
    preview.className = 'lp-preview-block'
    preview.style.background = palette.surface
    preview.style.color = palette.onSurface
    preview.style.setProperty('--lp-btn-primary', palette.primary)
    preview.style.setProperty('--lp-btn-primary-dark', palette.primaryDark)
    preview.innerHTML = `
      <span class="lp-kicker" style="color:${palette.primary};background:color-mix(in srgb,${palette.primary} 12%,transparent)">Landing</span>
      <h3 class="lp-title" style="color:${palette.onSurface}">${palette.label}</h3>
      <button type="button" class="lp-btn lp-btn-primary" style="background:${palette.primary}">Agendar</button>
      <button type="button" class="lp-btn lp-btn-outline" style="color:${palette.primary};border-color:${palette.primary}">Saiba mais</button>
    `

    const copyVars = copyBtn('Copiar CSS vars', () => {
      return Object.entries({
        '--lp-primary': palette.primary,
        '--lp-primary-dark': palette.primaryDark,
        '--lp-accent': palette.accent,
        '--lp-surface': palette.surface,
        '--lp-surface-alt': palette.surfaceAlt,
        '--lp-on-surface': palette.onSurface,
        '--lp-muted': palette.muted,
      })
        .map(([k, v]) => `${k}: ${v};`)
        .join('\n')
    })

    card.append(name, row, preview, copyVars)
    container.appendChild(card)
  }
}

function initTheme() {
  const stored = localStorage.getItem('theme')
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
  if (stored === 'dark' || (!stored && prefersDark)) {
    document.documentElement.classList.add('dark')
  }
}

function toggleTheme() {
  document.documentElement.classList.toggle('dark')
  localStorage.setItem('theme', isDark() ? 'dark' : 'light')
  updateSwatchHexDisplays()
  updateShadowDemos()
}

function initSearch() {
  const input = $('#kit-search')
  if (!input) return

  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase()
    $$('.kit-swatch, .lp-palette-card').forEach((el) => {
      const hay = el.dataset.search || ''
      el.classList.toggle('is-hidden', q.length > 0 && !hay.includes(q))
    })
  })
}

function initCopyHandlers() {
  $('#copy-all-light')?.addEventListener('click', () => copyText(buildCssBlock('light'), 'Bloco :root copiado'))
  $('#copy-all-dark')?.addEventListener('click', () => copyText(buildCssBlock('dark'), 'Bloco .dark copiado'))

  $$('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.copy
      const map = {
        'gradient-light': `background: ${GRADIENTS.primaryLight};`,
        'gradient-dark': `background: ${GRADIENTS.primaryDark};`,
        'font-app': TYPOGRAPHY.app.family,
        'font-app-url': TYPOGRAPHY.app.googleFontsUrl,
        'font-landing-url': TYPOGRAPHY.landing.googleFontsUrl,
      }
      if (map[key]) copyText(map[key])
    })
  })
}

function initNavHighlight() {
  const links = $$('.kit-nav-link')
  const sections = links.map((l) => document.querySelector(l.getAttribute('href'))).filter(Boolean)

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        links.forEach((l) => l.classList.toggle('is-active', l.getAttribute('href') === `#${entry.target.id}`))
      }
    },
    { rootMargin: '-20% 0px -60% 0px' },
  )

  sections.forEach((s) => observer.observe(s))
}

function init() {
  initTheme()
  renderColorGroups()
  renderShadows()
  renderTypography()
  renderRadiusTable()
  renderComponents()
  renderLandingPalettes()
  initSearch()
  initCopyHandlers()
  initNavHighlight()

  $('#theme-toggle')?.addEventListener('click', toggleTheme)
}

init()
})()
