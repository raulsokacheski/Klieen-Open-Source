import type { LandingLogoLayout } from '@/lib/landing-types'

/** Limiar largura/altura acima do qual tratamos a arte como horizontal. */
const HORIZONTAL_ASPECT_RATIO = 1.15

/** Infere formato do logo a partir das dimensões (upload ou leitura de arquivo). */
export function inferLogoLayoutFromDimensions(width: number, height: number): LandingLogoLayout {
  if (!width || !height || width <= 0 || height <= 0) return 'square'
  return width / height >= HORIZONTAL_ASPECT_RATIO ? 'horizontal' : 'square'
}

export function normalizeLogoLayout(value: unknown): LandingLogoLayout {
  return value === 'horizontal' ? 'horizontal' : 'square'
}

export function readImageFileDimensions(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new globalThis.Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve({ width: img.naturalWidth, height: img.naturalHeight })
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Não foi possível ler as dimensões da imagem.'))
    }
    img.src = url
  })
}

export function isSvgUrl(url: string): boolean {
  return /\.svg(\?|#|$)/i.test(url)
}
