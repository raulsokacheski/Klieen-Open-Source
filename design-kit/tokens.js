/**
 * KLIEEN Design Kit — dados estruturados
 * Fonte de verdade: src/app/globals.css, src/lib/landing-palettes.ts
 * Sincronizar manualmente quando o design system mudar.
 */
window.KLIEEN_TOKENS = {
APP_COLOR_GROUPS: [
  {
    id: 'primary',
    label: 'Primary (teal)',
    tokens: [
      { name: 'primary', cssVar: '--primary', tailwindBg: 'bg-primary', tailwindText: 'text-primary', light: '#005061', dark: '#8bd1e8' },
      { name: 'primary-container', cssVar: '--primary-container', tailwindBg: 'bg-primary-container', tailwindText: 'text-primary-container', light: '#18697d', dark: '#005061' },
      { name: 'primary-fixed', cssVar: '--primary-fixed', tailwindBg: 'bg-primary-fixed', tailwindText: 'text-primary-fixed', light: '#b2ebff', dark: '#b2ebff' },
      { name: 'primary-fixed-dim', cssVar: '--primary-fixed-dim', tailwindBg: 'bg-primary-fixed-dim', tailwindText: 'text-primary-fixed-dim', light: '#8bd1e8', dark: '#8bd1e8' },
      { name: 'on-primary', cssVar: '--on-primary', tailwindBg: 'bg-on-primary', tailwindText: 'text-on-primary', light: '#ffffff', dark: '#003542' },
      { name: 'on-primary-container', cssVar: '--on-primary-container', tailwindBg: 'bg-on-primary-container', tailwindText: 'text-on-primary-container', light: '#a0e6fe', dark: '#a0e6fe' },
      { name: 'on-primary-fixed', cssVar: '--on-primary-fixed', tailwindBg: 'bg-on-primary-fixed', tailwindText: 'text-on-primary-fixed', light: '#001f27', dark: '#001f27' },
      { name: 'inverse-primary', cssVar: '--inverse-primary', tailwindBg: 'bg-inverse-primary', tailwindText: 'text-inverse-primary', light: '#8bd1e8', dark: '#005061' },
    ],
  },
  {
    id: 'secondary',
    label: 'Secondary (green)',
    tokens: [
      { name: 'secondary', cssVar: '--secondary', tailwindBg: 'bg-secondary', tailwindText: 'text-secondary', light: '#3f665c', dark: '#a6cfc3' },
      { name: 'secondary-container', cssVar: '--secondary-container', tailwindBg: 'bg-secondary-container', tailwindText: 'text-secondary-container', light: '#bee8dc', dark: '#274e45' },
      { name: 'secondary-fixed', cssVar: '--secondary-fixed', tailwindBg: 'bg-secondary-fixed', tailwindText: 'text-secondary-fixed', light: '#c1ebdf', dark: '#c1ebdf' },
      { name: 'on-secondary', cssVar: '--on-secondary', tailwindBg: 'bg-on-secondary', tailwindText: 'text-on-secondary', light: '#ffffff', dark: '#0d372e' },
      { name: 'on-secondary-container', cssVar: '--on-secondary-container', tailwindBg: 'bg-on-secondary-container', tailwindText: 'text-on-secondary-container', light: '#436a60', dark: '#bee8dc' },
    ],
  },
  {
    id: 'tertiary',
    label: 'Tertiary (warm)',
    tokens: [
      { name: 'tertiary', cssVar: '--tertiary', tailwindBg: 'bg-tertiary', tailwindText: 'text-tertiary', light: '#6d3d00', dark: '#ffb873' },
      { name: 'tertiary-container', cssVar: '--tertiary-container', tailwindBg: 'bg-tertiary-container', tailwindText: 'text-tertiary-container', light: '#8f5201', dark: '#6a3b00' },
    ],
  },
  {
    id: 'surfaces',
    label: 'Surfaces',
    tokens: [
      { name: 'surface', cssVar: '--surface', tailwindBg: 'bg-surface', tailwindText: 'text-surface', light: '#f8f9fa', dark: '#111316' },
      { name: 'surface-dim', cssVar: '--surface-dim', tailwindBg: 'bg-surface-dim', tailwindText: 'text-surface-dim', light: '#e0e2e5', dark: '#111316' },
      { name: 'surface-bright', cssVar: '--surface-bright', tailwindBg: 'bg-surface-bright', tailwindText: 'text-surface-bright', light: '#ffffff', dark: '#373a3e' },
      { name: 'surface-container-lowest', cssVar: '--surface-container-lowest', tailwindBg: 'bg-surface-container-lowest', tailwindText: 'text-surface-container-lowest', light: '#ffffff', dark: '#0c0e11' },
      { name: 'surface-container-low', cssVar: '--surface-container-low', tailwindBg: 'bg-surface-container-low', tailwindText: 'text-surface-container-low', light: '#f3f4f6', dark: '#191c1f' },
      { name: 'surface-container', cssVar: '--surface-container', tailwindBg: 'bg-surface-container', tailwindText: 'text-surface-container', light: '#eceef1', dark: '#1d2023' },
      { name: 'surface-container-high', cssVar: '--surface-container-high', tailwindBg: 'bg-surface-container-high', tailwindText: 'text-surface-container-high', light: '#e4e6ea', dark: '#282a2e' },
      { name: 'surface-container-highest', cssVar: '--surface-container-highest', tailwindBg: 'bg-surface-container-highest', tailwindText: 'text-surface-container-highest', light: '#dcdfe3', dark: '#333539' },
      { name: 'on-surface', cssVar: '--on-surface', tailwindBg: 'bg-on-surface', tailwindText: 'text-on-surface', light: '#191c1f', dark: '#e0e2e7' },
      { name: 'on-surface-variant', cssVar: '--on-surface-variant', tailwindBg: 'bg-on-surface-variant', tailwindText: 'text-on-surface-variant', light: '#41484f', dark: '#c0c7d0' },
      { name: 'surface-tint', cssVar: '--surface-tint', tailwindBg: 'bg-surface-tint', tailwindText: 'text-surface-tint', light: '#13677b', dark: '#8bd1e8' },
    ],
  },
  {
    id: 'outline',
    label: 'Outline',
    tokens: [
      { name: 'outline', cssVar: '--outline', tailwindBg: 'bg-outline', tailwindText: 'text-outline', light: '#72787e', dark: '#8a9199' },
      { name: 'outline-variant', cssVar: '--outline-variant', tailwindBg: 'bg-outline-variant', tailwindText: 'text-outline-variant', light: '#c1c7ce', dark: '#40484f' },
    ],
  },
  {
    id: 'error',
    label: 'Error',
    tokens: [
      { name: 'error', cssVar: '--error', tailwindBg: 'bg-error', tailwindText: 'text-error', light: '#ba1a1a', dark: '#ffb4ab' },
      { name: 'error-container', cssVar: '--error-container', tailwindBg: 'bg-error-container', tailwindText: 'text-error-container', light: '#ffdad6', dark: '#93000a' },
      { name: 'on-error', cssVar: '--on-error', tailwindBg: 'bg-on-error', tailwindText: 'text-on-error', light: '#ffffff', dark: '#690005' },
      { name: 'on-error-container', cssVar: '--on-error-container', tailwindBg: 'bg-on-error-container', tailwindText: 'text-on-error-container', light: '#93000a', dark: '#ffdad6' },
    ],
  },
  {
    id: 'inverse',
    label: 'Inverse',
    tokens: [
      { name: 'inverse-surface', cssVar: '--inverse-surface', tailwindBg: 'bg-inverse-surface', tailwindText: 'text-inverse-surface', light: '#2e3133', dark: '#e0e2e7' },
      { name: 'inverse-on-surface', cssVar: '--inverse-on-surface', tailwindBg: 'bg-inverse-on-surface', tailwindText: 'text-inverse-on-surface', light: '#f0f1f3', dark: '#2d3134' },
    ],
  },
  {
    id: 'aliases',
    label: 'Aliases',
    tokens: [
      { name: 'background', cssVar: '--background', tailwindBg: 'bg-background', tailwindText: 'text-background', light: '#f8f9fa', dark: '#111316' },
      { name: 'foreground', cssVar: '--foreground', tailwindBg: 'bg-foreground', tailwindText: 'text-foreground', light: '#191c1f', dark: '#e0e2e7' },
      { name: 'card', cssVar: '--card', tailwindBg: 'bg-card', tailwindText: 'text-card', light: '#ffffff', dark: '#1d2023' },
    ],
  },
],

LANDING_PALETTES: [
  { id: 'teal', label: 'Teal (KLIEEN)', primary: '#005061', primaryDark: '#003d4f', accent: '#8bd1e8', surface: '#f3fafb', surfaceAlt: '#ffffff', onSurface: '#0c2027', muted: '#5b6f76' },
  { id: 'musgo', label: 'Verde-musgo', primary: '#8d9f94', primaryDark: '#6f8079', accent: '#bad875', surface: '#f7f8f5', surfaceAlt: '#ffffff', onSurface: '#1f2a23', muted: '#5e6e64' },
  { id: 'vermelho', label: 'Vermelho clássico', primary: '#ed2c33', primaryDark: '#c11f25', accent: '#f7bbbc', surface: '#fbf6f6', surfaceAlt: '#ffffff', onSurface: '#1f1212', muted: '#7a5f5f' },
  { id: 'dark', label: 'Dark gold', primary: '#e8c98b', primaryDark: '#c9a55c', accent: '#f3e7c6', surface: '#121212', surfaceAlt: '#1c1c1c', onSurface: '#f3f3f3', muted: '#9a9a9a' },
  { id: 'bege', label: 'Bege / Areia', primary: '#a98668', primaryDark: '#82664f', accent: '#e6d3bb', surface: '#faf6f1', surfaceAlt: '#ffffff', onSurface: '#2b2218', muted: '#6e5c48' },
  { id: 'azul-marinho', label: 'Azul-marinho', primary: '#1e3a5f', primaryDark: '#142844', accent: '#a8c3df', surface: '#f5f8fc', surfaceAlt: '#ffffff', onSurface: '#0e1c2c', muted: '#516275' },
  { id: 'lavanda', label: 'Lavanda', primary: '#6b5b95', primaryDark: '#534672', accent: '#d4c4e8', surface: '#f8f6fc', surfaceAlt: '#ffffff', onSurface: '#1f1a2e', muted: '#6b6578' },
  { id: 'coral', label: 'Coral', primary: '#e07a5f', primaryDark: '#b85c44', accent: '#f5d0c5', surface: '#fdf8f6', surfaceAlt: '#ffffff', onSurface: '#2c1810', muted: '#8a6a5c' },
  { id: 'grafite', label: 'Grafite', primary: '#4a5568', primaryDark: '#2d3748', accent: '#cbd5e0', surface: '#f7fafc', surfaceAlt: '#ffffff', onSurface: '#1a202c', muted: '#718096' },
  { id: 'floresta', label: 'Floresta', primary: '#2f5233', primaryDark: '#1e351f', accent: '#a3c9a8', surface: '#f4faf4', surfaceAlt: '#ffffff', onSurface: '#142016', muted: '#5a6b5c' },
  { id: 'rosa-po', label: 'Rosa pó', primary: '#c77b8b', primaryDark: '#a35d6d', accent: '#f0d6dc', surface: '#fdf6f8', surfaceAlt: '#ffffff', onSurface: '#2a151c', muted: '#85656f' },
  { id: 'indigo', label: 'Índigo', primary: '#4338ca', primaryDark: '#3730a3', accent: '#c7d2fe', surface: '#f5f7ff', surfaceAlt: '#ffffff', onSurface: '#1e1b4b', muted: '#6366a8' },
],

TYPOGRAPHY: {
  app: {
    family: "'Manrope', system-ui, sans-serif",
    googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap',
    mono: "'Geist Mono', ui-monospace, monospace",
    samples: [
      { id: 'kicker', label: 'Kicker / label', classes: 'text-[10px] font-bold uppercase tracking-widest text-outline', css: 'font-size: 10px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase;' },
      { id: 'label', label: 'Form label', classes: 'text-[10px] font-semibold text-on-surface-variant uppercase tracking-wide', css: 'font-size: 10px; font-weight: 600; letter-spacing: 0.025em; text-transform: uppercase;' },
      { id: 'body', label: 'Corpo (text-sm)', classes: 'text-sm font-medium text-on-surface', css: 'font-size: 14px; font-weight: 500;' },
      { id: 'title', label: 'Título de página', classes: 'text-xl sm:text-2xl font-extrabold tracking-tight text-on-surface', css: 'font-size: 1.25rem; font-weight: 800; letter-spacing: -0.025em;' },
      { id: 'kpi', label: 'Valor KPI', classes: 'text-3xl font-extrabold tabular-nums tracking-tight text-on-surface', css: 'font-size: 1.875rem; font-weight: 800; font-variant-numeric: tabular-nums;' },
    ],
  },
  landing: {
    family: "'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif",
    display: "'Cormorant Garamond', 'Times New Roman', serif",
    googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;600;700&family=Inter:wght@400;500;600;700&display=swap',
    samples: [
      { id: 'lp-kicker', label: '.lp-kicker', css: 'font-size: 0.7rem; font-weight: 700; letter-spacing: 0.18em; text-transform: uppercase;' },
      { id: 'lp-title', label: '.lp-title', css: 'font-size: clamp(1.75rem, 3.2vw, 2.6rem); font-weight: 600; line-height: 1.15; font-family: Cormorant Garamond, serif;' },
      { id: 'lp-text', label: '.lp-text', css: 'font-size: 1rem; line-height: 1.7;' },
      { id: 'lp-btn', label: '.lp-btn', css: 'font-size: 0.95rem; font-weight: 600;' },
    ],
  },
},

SHADOWS: [
  { id: 'ambient', label: 'shadow-ambient', light: '0px 4px 20px rgba(0, 80, 97, 0.06)', dark: '0px 4px 20px rgba(0, 0, 0, 0.2)', className: 'shadow-ambient' },
  { id: 'hero-soft', label: 'Hero card soft', light: '0 2px 12px rgba(0, 80, 97, 0.06)', dark: '0 2px 12px rgba(0, 80, 97, 0.06)', className: 'shadow-[0_2px_12px_rgba(0,80,97,0.06)]' },
  { id: 'hero-medium', label: 'Hero card medium', light: '0 4px 28px rgba(0, 80, 97, 0.09)', dark: '0 4px 28px rgba(0, 80, 97, 0.09)', className: 'shadow-[0_4px_28px_rgba(0,80,97,0.09)]' },
  { id: 'drawer', label: 'Marketing drawer', light: '0 25px 50px -12px rgb(0 0 0 / 0.25)', dark: '0 25px 50px -12px rgb(0 0 0 / 0.25)', className: 'shadow-2xl' },
],

RADIUS_SPACING: [
  { token: 'rounded-xl', px: '12px', usage: 'Inputs, botões, tabs' },
  { token: 'rounded-2xl', px: '16px', usage: 'Cards médios, modais, avatars' },
  { token: 'rounded-3xl', px: '24px', usage: 'Cards hero, painéis principais' },
  { token: 'rounded-full', px: '9999px', usage: 'Chips, pills landing, badges' },
  { token: 'p-4 / p-5 / p-6', px: '16 / 20 / 24px', usage: 'Padding de cards e seções' },
  { token: 'gap-2 / gap-4', px: '8 / 16px', usage: 'Gaps em grids e flex' },
  { token: 'h-10 / h-11', px: '40 / 44px', usage: 'Altura de inputs e search' },
],

COMPONENTS: {
  buttonPrimary: {
    label: 'Botão primário sólido',
    tailwind: 'rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer',
    css: 'border-radius: 12px; background: var(--primary); color: var(--on-primary); padding: 0.625rem 1rem; font-size: 14px; font-weight: 600;',
  },
  buttonGradient: {
    label: 'Botão CTA gradiente',
    tailwind: 'rounded-xl px-4 py-2.5 text-sm font-bold text-on-primary shadow-md gradient-primary hover:brightness-110 active:scale-[0.99] cursor-pointer',
    css: 'border-radius: 12px; background: linear-gradient(135deg, var(--primary), var(--primary-container)); color: var(--on-primary); padding: 0.625rem 1rem; font-weight: 700;',
  },
  buttonOutline: {
    label: 'Botão outline',
    tailwind: 'rounded-xl border border-outline-variant/40 px-3 py-2 text-xs font-semibold text-on-surface-variant hover:bg-surface-container-high/60 cursor-pointer',
    css: 'border-radius: 12px; border: 1px solid color-mix(in srgb, var(--outline-variant) 40%, transparent); padding: 0.5rem 0.75rem; font-size: 12px;',
  },
  buttonOutlinePrimary: {
    label: 'Botão outline primário',
    tailwind: 'rounded-xl border border-primary/30 px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/8 cursor-pointer',
    css: 'border-radius: 12px; border: 1px solid color-mix(in srgb, var(--primary) 30%, transparent); color: var(--primary);',
  },
  buttonDestructive: {
    label: 'Botão destrutivo',
    tailwind: 'rounded-xl bg-error px-4 py-2.5 text-sm font-semibold text-on-error hover:opacity-90 cursor-pointer',
    css: 'border-radius: 12px; background: var(--error); color: var(--on-error);',
  },
  buttonGhostDanger: {
    label: 'Ghost danger',
    tailwind: 'rounded-xl px-3 py-2 text-xs font-semibold text-error/70 hover:bg-error/8 hover:text-error cursor-pointer',
    css: 'border-radius: 12px; color: color-mix(in srgb, var(--error) 70%, transparent);',
  },
  input: {
    label: 'Input dashboard',
    tailwind: 'w-full px-3 py-2.5 rounded-xl bg-surface border border-outline-variant/40 text-sm text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/50 transition',
    css: 'width: 100%; padding: 0.625rem 0.75rem; border-radius: 12px; background: var(--surface); border: 1px solid color-mix(in srgb, var(--outline-variant) 40%, transparent); font-size: 14px;',
  },
  inputLabel: {
    label: 'Label de formulário',
    tailwind: 'block text-[10px] font-semibold text-on-surface-variant uppercase tracking-wide mb-1',
    css: 'display: block; font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.025em; margin-bottom: 0.25rem;',
  },
  cardPrimary: {
    label: 'Card primary',
    tailwind: 'rounded-3xl bg-surface-container-lowest shadow-ambient p-5 sm:p-6',
    css: 'border-radius: 24px; background: var(--surface-container-lowest); box-shadow: 0px 4px 20px rgba(0, 80, 97, 0.06); padding: 1.25rem 1.5rem;',
  },
  cardSecondary: {
    label: 'Card secondary',
    tailwind: 'rounded-2xl bg-surface-container-low p-4 sm:p-5',
    css: 'border-radius: 16px; background: var(--surface-container-low); padding: 1rem 1.25rem;',
  },
  cardInline: {
    label: 'Card inline bordered',
    tailwind: 'rounded-2xl border border-outline-variant/40 bg-transparent p-3 sm:p-4',
    css: 'border-radius: 16px; border: 1px solid color-mix(in srgb, var(--outline-variant) 40%, transparent); padding: 0.75rem 1rem;',
  },
  chipSuccess: {
    label: 'Chip success',
    tailwind: 'inline-flex items-center gap-1.5 rounded-full border border-primary bg-primary px-2.5 py-1.5 text-[11px] font-semibold text-on-primary shadow-sm',
    css: 'border-radius: 9999px; border: 1px solid var(--primary); background: var(--primary); color: var(--on-primary); font-size: 11px;',
  },
  chipWarning: {
    label: 'Chip warning',
    tailwind: 'inline-flex items-center gap-1.5 rounded-full border border-dashed border-primary/40 bg-primary-fixed/50 px-2.5 py-1.5 text-[11px] font-semibold text-primary',
    css: 'border-radius: 9999px; border: 1px dashed color-mix(in srgb, var(--primary) 40%, transparent); background: color-mix(in srgb, var(--primary-fixed) 50%, transparent);',
  },
  chipNeutral: {
    label: 'Chip neutral',
    tailwind: 'inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary-fixed/60 px-2.5 py-1.5 text-[11px] font-semibold text-primary',
    css: 'border-radius: 9999px; border: 1px solid color-mix(in srgb, var(--primary) 30%, transparent); background: color-mix(in srgb, var(--primary-fixed) 60%, transparent);',
  },
  chipDanger: {
    label: 'Chip danger',
    tailwind: 'inline-flex items-center gap-1.5 rounded-full border border-error/35 bg-error/10 px-2.5 py-1.5 text-[11px] font-semibold text-error',
    css: 'border-radius: 9999px; border: 1px solid color-mix(in srgb, var(--error) 35%, transparent); background: color-mix(in srgb, var(--error) 10%, transparent); color: var(--error);',
  },
},

GRADIENTS: {
  primaryLight: 'linear-gradient(135deg, #005061, #18697d)',
  primaryDark: 'linear-gradient(135deg, #48c4df 0%, #138aa8 42%, #045a6e 100%)',
},

BRAND: {
  name: 'KLIEEN',
  tagline: 'SIMPLIFIQUE. AGENDE.',
  primaryHex: '#005061',
  logoWordmark: '../public/brand/logo-klieen.svg',
  logoIcon: '../public/brand/icon-klieen.svg',
},
}
