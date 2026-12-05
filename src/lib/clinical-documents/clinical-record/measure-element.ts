/** Espaço vertical entre blocos da ficha (mb-2 nos sections). */
export const CLINICAL_BLOCK_GAP_PX = 8;

/** Folga extra na paginação — arredondamento, bordas e variação de cabeçalho. */
export function getClinicalPaginationSafetyPx(paperSize: "a4" | "a5"): number {
  return paperSize === "a5" ? 12 : 8;
}

function readElementScaleY(el: HTMLElement): number {
  const transform = window.getComputedStyle(el).transform;
  if (!transform || transform === "none") return 1;
  try {
    return new DOMMatrixReadOnly(transform).d;
  } catch {
    return 1;
  }
}

/** Compensa `transform: scale` do preview para a paginação usar o tamanho da folha. */
function getAncestorScaleY(el: HTMLElement): number {
  let scale = 1;
  let node: HTMLElement | null = el.parentElement;
  while (node && node !== document.documentElement) {
    scale *= readElementScaleY(node);
    node = node.parentElement;
  }
  return scale > 0.001 ? scale : 1;
}

function unscalePx(px: number, scale: number): number {
  return px / scale;
}

/** Altura do bloco incluindo margem inferior do conteúdo interno. */
export function readClinicalBlockHeight(el: HTMLElement | null | undefined): number {
  if (!el) return 0;

  const scale = getAncestorScaleY(el);
  const rootRect = el.getBoundingClientRect();
  const content = el.lastElementChild as HTMLElement | null;
  if (!content) return Math.ceil(unscalePx(rootRect.height, scale));

  const contentRect = content.getBoundingClientRect();
  const marginBottom = parseFloat(window.getComputedStyle(content).marginBottom) || 0;
  return Math.ceil(
    unscalePx(contentRect.bottom - rootRect.top, scale) + marginBottom,
  );
}

/** Altura do elemento incluindo margens verticais externas. */
export function readClinicalChromeHeight(el: HTMLElement | null | undefined): number {
  if (!el) return 0;

  const scale = getAncestorScaleY(el);
  const rect = el.getBoundingClientRect();
  const style = window.getComputedStyle(el);
  const marginTop = parseFloat(style.marginTop) || 0;
  const marginBottom = parseFloat(style.marginBottom) || 0;
  return Math.ceil(unscalePx(rect.height, scale) + marginTop + marginBottom);
}
