import { CLINICAL_BLOCK_GAP_PX } from "./measure-element";

function sumBlockHeights(indices: number[], blockHeights: number[]): number {
  return indices.reduce((sum, idx, i) => {
    const gap = i > 0 ? CLINICAL_BLOCK_GAP_PX : 0;
    return sum + gap + Math.max(0, blockHeights[idx] ?? 0);
  }, 0);
}

function pageChromeHeight(
  pageIndex: number,
  totalPages: number,
  headerHeightPx: number,
  footerHeightPx: number,
  patientHeightPx: number,
): number {
  let chrome = headerHeightPx;
  if (pageIndex === 0) chrome += patientHeightPx;
  if (pageIndex === totalPages - 1) chrome += footerHeightPx;
  return chrome;
}

/** Empacota blocos sem reservar rodapé (rodapé só na última folha). */
function paginateGreedy(
  blockHeights: number[],
  pageInnerHeightPx: number,
  headerHeightPx: number,
  patientHeightPx: number,
): number[][] {
  if (blockHeights.length === 0) {
    return [[]];
  }

  const pages: number[][] = [];
  let current: number[] = [];
  let usedBlocks = 0;
  let isFirstPage = true;

  const blockBudget = () => {
    const chrome =
      headerHeightPx + (isFirstPage ? patientHeightPx : 0);
    return Math.max(0, pageInnerHeightPx - chrome);
  };

  for (let i = 0; i < blockHeights.length; i++) {
    const h = Math.max(0, blockHeights[i] ?? 0);
    const gap = current.length > 0 ? CLINICAL_BLOCK_GAP_PX : 0;
    const budget = blockBudget();

    if (current.length > 0 && usedBlocks + gap + h > budget) {
      pages.push(current);
      current = [i];
      usedBlocks = h;
      isFirstPage = false;
      continue;
    }

    usedBlocks += gap + h;
    current.push(i);
  }

  if (current.length > 0) {
    pages.push(current);
  }

  return pages.length > 0 ? pages : [[]];
}

/** Garante espaço para o rodapé (assinatura) apenas na última folha. */
function rebalanceLastPageForFooter(
  pages: number[][],
  blockHeights: number[],
  pageInnerHeightPx: number,
  headerHeightPx: number,
  footerHeightPx: number,
  patientHeightPx: number,
): number[][] {
  if (footerHeightPx <= 0 || pages.length === 0) {
    return pages;
  }

  const next = pages.map((page) => [...page]);

  while (true) {
    const lastIdx = next.length - 1;
    const lastPage = next[lastIdx];
    const chrome = pageChromeHeight(
      lastIdx,
      next.length,
      headerHeightPx,
      footerHeightPx,
      patientHeightPx,
    );
    const used = sumBlockHeights(lastPage, blockHeights);

    if (used + chrome <= pageInnerHeightPx) {
      return next;
    }

    if (lastPage.length <= 1) {
      return next;
    }

    const moved = lastPage.pop()!;
    if (lastPage.length === 0) {
      next.pop();
    }
    next.push([moved]);
  }
}

/** Agrupa índices de blocos em páginas conforme altura disponível (px). */
export function paginateClinicalRecordBlocks(
  blockHeights: number[],
  pageInnerHeightPx: number,
  headerHeightPx: number,
  footerHeightPx: number,
  patientHeightPx: number,
): number[][] {
  const packed = paginateGreedy(
    blockHeights,
    pageInnerHeightPx,
    headerHeightPx,
    patientHeightPx,
  );

  return rebalanceLastPageForFooter(
    packed,
    blockHeights,
    pageInnerHeightPx,
    headerHeightPx,
    footerHeightPx,
    patientHeightPx,
  );
}
