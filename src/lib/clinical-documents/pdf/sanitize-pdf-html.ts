import 'server-only'

import DOMPurify from 'isomorphic-dompurify'
import {
  CLINICAL_HTML_CONFIG,
  escapeStyleMarkupForSanitizer,
} from '@/lib/security/sanitize-clinical-html'

/*
 * HTML do PDF vem do navegador (modo `html`) ou foi capturado no navegador e persistido.
 * O Chromium do servidor não pode buscar nada por ele: tags que carregam recurso, navegam
 * ou executam algo saem; CSS só mantém `url(data:...)`. O CSS legítimo já vem inline
 * (`<style>`) e as imagens são embutidas depois por `inlinePdfImages`.
 */

const PDF_HTML_CONFIG = {
  ...CLINICAL_HTML_CONFIG,
  FORBID_TAGS: [
    ...CLINICAL_HTML_CONFIG.FORBID_TAGS,
    'link',
    'base',
    'meta',
    'frame',
    'frameset',
    'noscript',
    'portal',
    'video',
    'audio',
    'source',
    'track',
  ],
  FORBID_ATTR: ['srcset', 'sizes', 'poster', 'background', 'ping', 'action', 'formaction', 'lowsrc', 'dynsrc', 'longdesc'],
  RETURN_DOM: true as const,
}

const CSS_IMPORT = /@import\b[^;]*;?/gi
const CSS_URL = /url\(\s*(['"]?)(.*?)\1\s*\)/gi

/** Remove `@import` e troca todo `url(...)` que não seja `data:` por `none`. */
export function sanitizePdfCss(css: string): string {
  return css
    .replace(CSS_IMPORT, '')
    .replace(CSS_URL, (match, _quote: string, target: string) =>
      target.trim().toLowerCase().startsWith('data:') ? match : 'none',
    )
}

function scrubAttributes(el: Element) {
  const tag = el.localName.toLowerCase()
  for (const attr of Array.from(el.attributes)) {
    const name = attr.name.toLowerCase()
    if (name === 'style') {
      el.setAttribute(attr.name, sanitizePdfCss(attr.value))
    } else if ((name === 'href' || name === 'xlink:href') && tag !== 'a' && !attr.value.trim().startsWith('#')) {
      el.removeAttribute(attr.name)
    } else if (name === 'src' && tag !== 'img') {
      el.removeAttribute(attr.name)
    }
  }
}

/** Sanitiza o documento e devolve o `<html>` (DOM) pronto para embutir imagens. */
export function sanitizePdfHtmlToDom(html: string): HTMLElement {
  const root = DOMPurify.sanitize(escapeStyleMarkupForSanitizer(html.trim()), PDF_HTML_CONFIG) as HTMLElement
  scrubAttributes(root)
  for (const el of Array.from(root.querySelectorAll('*'))) scrubAttributes(el)
  for (const style of Array.from(root.querySelectorAll('style'))) {
    style.textContent = sanitizePdfCss(style.textContent ?? '')
  }
  return root
}
