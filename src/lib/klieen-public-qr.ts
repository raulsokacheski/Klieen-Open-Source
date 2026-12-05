import QRCode from 'qrcode'

const KLIEEN_LOGO_ICON_SRC = '/brand/icon-klieen.svg'

/** Paths do ícone K (viewBox 0 0 8466.66 8466.66) — embutidos no SVG para gráfica offline. */
const KLIEEN_ICON_VIEWBOX = '0 0 8466.66 8466.66'
const KLIEEN_ICON_MARKUP = [
  '<circle cx="6559.44" cy="1468.3" r="469.12"/>',
  '<path d="M2675.78 3918.67c22.04,276.69 187.26,354.28 222.66,377.39 4.56,-3.43 177.09,-148.61 260.47,-272.88 55.3,-82.41 43.78,-194.29 40.59,-363.83l-9.63 -1847.7c-143.45,-1101.54 -1591.3,-1074.12 -1729.85,-15.3l-14.58 4480.65c-127.07,1417.4 1436.93,1543.32 1724.78,528.48 42.49,-300.13 33.7,-448.07 30.89,-703.88 -5.77,-524.14 -1.74,-627.06 212.03,-1030.85l2125.19 2161.94c687.16,680.38 2039.96,-196.45 1243.2,-1240.25l-2146.73 -2204.12 1447.11 -1489.47c121.19,-219.88 -116.48,-547.87 -411.1,-327.88l-2559.46 2609.01c-369.02,316.28 -485.87,1038.91 -438.2,2007.01 -41.65,466.86 -678.54,486.3 -695.8,-26.43l2.56 -4672.74c-14.99,-384.8 644.62,-538.71 689.13,-22.99l6.74 2053.84zm3156.21 2866.22l-2065.65 -2145.98 490.55 -503.49 1360.62 1419.2 707.11 734.71c451.19,421.44 -98.84,896.2 -492.63,495.56z"/>',
].join('')

export type KlieenPublicQrTheme = 'light' | 'dark'
export type KlieenPublicQrFormat = 'png' | 'svg'

/** Cores do QR — light = download/impressão; dark = preview no UI escuro. */
const QR_THEME_COLORS: Record<
  KlieenPublicQrTheme,
  { dark: string; light: string; logoPlate: string; logoFill: string }
> = {
  light: {
    dark: '#005061',
    light: '#F3FAFB',
    logoPlate: '#ffffff',
    logoFill: '#005061',
  },
  dark: {
    // Módulos claros em fundo escuro — contraste alto; scanners modernos leem bem.
    dark: '#8BD1E8',
    light: '#191C1F',
    logoPlate: '#191C1F',
    logoFill: '#005061',
  },
}

/** Preview na UI — leve o bastante para gerar a cada troca de tema. */
export const KLIEEN_PUBLIC_QR_PREVIEW_WIDTH = 400
/** PNG para download/impressão (~17 cm @ 300 dpi). */
export const KLIEEN_PUBLIC_QR_PRINT_WIDTH = 2000

export const KLIEEN_PUBLIC_QR_OPTIONS = {
  errorCorrectionLevel: 'H' as const,
  margin: 1,
  width: KLIEEN_PUBLIC_QR_PREVIEW_WIDTH,
  color: {
    dark: QR_THEME_COLORS.light.dark,
    light: QR_THEME_COLORS.light.light,
  },
}

const LOGO_BOX_RATIO = 0.24
const LOGO_ICON_RATIO = 0.17
const LOGO_RADIUS_RATIO = 0.22

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  if (typeof ctx.roundRect === 'function') {
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, r)
    return
  }
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.lineTo(x + w - radius, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius)
  ctx.lineTo(x + w, y + h - radius)
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
  ctx.lineTo(x + radius, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius)
  ctx.lineTo(x, y + radius)
  ctx.quadraticCurveTo(x, y, x + radius, y)
  ctx.closePath()
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Não foi possível carregar o ícone da marca.'))
    img.src = src
  })
}

type GenerateKlieenPublicQrOptions = {
  /** `light` (padrão) para download/impressão; `dark` para preview no tema escuro. */
  theme?: KlieenPublicQrTheme
  /** Largura do canvas em px. Preview = 400; download = 2000. */
  width?: number
}

/** Gera QR da página pública com ícone K embutido (preview e download idênticos no tema light). */
export async function generateKlieenPublicQrDataUrl(
  url: string,
  options: GenerateKlieenPublicQrOptions = {},
): Promise<string> {
  if (typeof document === 'undefined') {
    throw new Error('generateKlieenPublicQrDataUrl requer ambiente de browser')
  }

  const theme = options.theme ?? 'light'
  const colors = QR_THEME_COLORS[theme]
  const width = options.width ?? KLIEEN_PUBLIC_QR_PREVIEW_WIDTH

  const canvas = document.createElement('canvas')
  await QRCode.toCanvas(canvas, url, {
    ...KLIEEN_PUBLIC_QR_OPTIONS,
    width,
    color: { dark: colors.dark, light: colors.light },
  })

  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D indisponível')

  const size = canvas.width
  const boxSize = Math.round(size * LOGO_BOX_RATIO)
  const iconSize = Math.round(size * LOGO_ICON_RATIO)
  const boxX = Math.round((size - boxSize) / 2)
  const boxY = Math.round((size - boxSize) / 2)
  const iconX = Math.round((size - iconSize) / 2)
  const iconY = Math.round((size - iconSize) / 2)
  const radius = Math.round(boxSize * LOGO_RADIUS_RATIO)
  const border = Math.max(2, Math.round(size * 0.012))

  ctx.save()
  drawRoundedRect(ctx, boxX, boxY, boxSize, boxSize, radius)
  ctx.fillStyle = colors.logoPlate
  ctx.fill()
  ctx.lineWidth = border
  ctx.strokeStyle = colors.logoPlate
  ctx.stroke()
  drawRoundedRect(
    ctx,
    boxX + border,
    boxY + border,
    boxSize - border * 2,
    boxSize - border * 2,
    Math.max(4, radius - border),
  )
  ctx.fillStyle = colors.logoFill
  ctx.fill()
  ctx.restore()

  const icon = await loadImage(KLIEEN_LOGO_ICON_SRC)
  ctx.save()
  ctx.filter = 'brightness(0) invert(1)'
  ctx.drawImage(icon, iconX, iconY, iconSize, iconSize)
  ctx.restore()

  return canvas.toDataURL('image/png')
}

function parseSvgRootAttrs(svg: string): { viewBoxW: number; viewBoxH: number } {
  const vb = svg.match(/viewBox="([^"]+)"/i)?.[1]
  if (vb) {
    const parts = vb.trim().split(/[\s,]+/).map(Number)
    if (parts.length === 4 && parts.every((n) => Number.isFinite(n))) {
      return { viewBoxW: parts[2], viewBoxH: parts[3] }
    }
  }
  return { viewBoxW: 1, viewBoxH: 1 }
}

function buildLogoOverlaySvg(
  viewBoxW: number,
  viewBoxH: number,
  colors: (typeof QR_THEME_COLORS)[KlieenPublicQrTheme],
): string {
  const size = Math.min(viewBoxW, viewBoxH)
  const boxSize = size * LOGO_BOX_RATIO
  const iconSize = size * LOGO_ICON_RATIO
  const boxX = (viewBoxW - boxSize) / 2
  const boxY = (viewBoxH - boxSize) / 2
  const iconX = (viewBoxW - iconSize) / 2
  const iconY = (viewBoxH - iconSize) / 2
  const radius = boxSize * LOGO_RADIUS_RATIO
  const border = Math.max(size * 0.012, size / 200)
  const innerX = boxX + border
  const innerY = boxY + border
  const innerSize = boxSize - border * 2
  const innerRadius = Math.max(radius - border, size * 0.02)

  return [
    `<rect x="${boxX.toFixed(4)}" y="${boxY.toFixed(4)}" width="${boxSize.toFixed(4)}" height="${boxSize.toFixed(4)}" rx="${radius.toFixed(4)}" ry="${radius.toFixed(4)}" fill="${colors.logoPlate}"/>`,
    `<rect x="${innerX.toFixed(4)}" y="${innerY.toFixed(4)}" width="${innerSize.toFixed(4)}" height="${innerSize.toFixed(4)}" rx="${innerRadius.toFixed(4)}" ry="${innerRadius.toFixed(4)}" fill="${colors.logoFill}"/>`,
    `<svg x="${iconX.toFixed(4)}" y="${iconY.toFixed(4)}" width="${iconSize.toFixed(4)}" height="${iconSize.toFixed(4)}" viewBox="${KLIEEN_ICON_VIEWBOX}" overflow="visible">`,
    `<g fill="#ffffff">${KLIEEN_ICON_MARKUP}</g>`,
    `</svg>`,
  ].join('')
}

/**
 * SVG vetorial com logo embutido (autocontido) — ideal para gráfica / impressão em qualquer escala.
 * Sempre tema light (contraste de impressão).
 */
export async function generateKlieenPublicQrSvg(
  url: string,
  options: { theme?: KlieenPublicQrTheme; width?: number } = {},
): Promise<string> {
  const theme = options.theme ?? 'light'
  const colors = QR_THEME_COLORS[theme]
  const width = options.width ?? KLIEEN_PUBLIC_QR_PRINT_WIDTH

  const raw = await QRCode.toString(url, {
    type: 'svg',
    errorCorrectionLevel: 'H',
    margin: 1,
    width,
    color: { dark: colors.dark, light: colors.light },
  })

  const { viewBoxW, viewBoxH } = parseSvgRootAttrs(raw)
  const overlay = buildLogoOverlaySvg(viewBoxW, viewBoxH, colors)

  // Força crispEdges e injeta o logo antes do fechamento.
  const withRendering = raw.includes('shape-rendering=')
    ? raw
    : raw.replace('<svg ', '<svg shape-rendering="crispEdges" ')

  if (!withRendering.includes('</svg>')) {
    throw new Error('SVG do QR Code inválido')
  }

  return withRendering.replace('</svg>', `${overlay}</svg>`)
}

/** iOS/Safari costuma ignorar `download` em blob — share sheet é o fallback confiável. */
function shouldPreferNativeShareForDownload(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  )
}

/** Baixa arquivo no dispositivo. Desktop: download direto; iOS: share sheet quando disponível. */
export async function downloadKlieenPublicQrFile(
  content: BlobPart,
  filename: string,
  mime: string,
) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime })
  const file = new File([blob], filename, { type: mime })

  if (
    shouldPreferNativeShareForDownload() &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({ files: [file], title: filename })
      return
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
    }
  }

  const objectUrl = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = filename
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 2_000)
}

export async function downloadKlieenPublicQr(
  slug: string,
  format: KlieenPublicQrFormat,
  origin?: string,
) {
  const url = getPublicBookingUrl(slug, origin)
  const baseName = `KLIEEN-${slug}-qr`

  if (format === 'svg') {
    const svg = await generateKlieenPublicQrSvg(url, { theme: 'light' })
    await downloadKlieenPublicQrFile(svg, `${baseName}.svg`, 'image/svg+xml;charset=utf-8')
    return
  }

  const dataUrl = await generateKlieenPublicQrDataUrl(url, {
    theme: 'light',
    width: KLIEEN_PUBLIC_QR_PRINT_WIDTH,
  })
  const res = await fetch(dataUrl)
  const blob = await res.blob()
  await downloadKlieenPublicQrFile(blob, `${baseName}.png`, 'image/png')
}

export function getPublicBookingUrl(slug: string, origin?: string): string {
  const trimmed = origin?.trim()
  const base =
    (trimmed || null) ??
    (typeof window !== 'undefined' ? window.location.origin : process.env.NEXT_PUBLIC_APP_URL?.trim()) ??
    'http://localhost:3000'
  return `${base.replace(/\/$/, '')}/${slug}`
}
