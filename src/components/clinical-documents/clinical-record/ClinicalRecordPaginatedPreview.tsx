"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DocumentPaperFrame } from "@/components/clinical-documents/DocumentPaperFrame";
import { ClinicalRecordPreviewPage } from "@/components/clinical-documents/clinical-record/ClinicalRecordPreviewPage";
import { getClinicalPageContentHeightPx } from "@/lib/clinical-documents/clinical-record/page-dimensions";
import {
  readClinicalBlockHeight,
  readClinicalChromeHeight,
} from "@/lib/clinical-documents/clinical-record/measure-element";
import { paginateClinicalRecordBlocks } from "@/lib/clinical-documents/clinical-record/paginate-blocks";

export type ClinicalRecordPreviewBlock = {
  id: string;
  node: ReactNode;
};

type ClinicalRecordPaginatedPreviewProps = {
  paperSize: "a4" | "a5";
  watermark: ReactNode;
  renderHeader: (pageNumber: number, totalPages: number) => ReactNode;
  renderFooter: () => ReactNode;
  patientBlock: ReactNode | null;
  blocks: ClinicalRecordPreviewBlock[];
  embedded?: boolean;
  /** Quando false, não expõe o id usado para captura de HTML (preview duplicado). */
  capturePrintRoot?: boolean;
};

/** Páginas usadas só na medição do cabeçalho (inclui linha "Página X de Y"). */
const HEADER_MEASURE_PAGES = 2;

export function ClinicalRecordPaginatedPreview({
  paperSize,
  watermark,
  renderHeader,
  renderFooter,
  patientBlock,
  blocks,
  embedded = false,
  capturePrintRoot = true,
}: ClinicalRecordPaginatedPreviewProps) {
  const measureRootRef = useRef<HTMLDivElement>(null);
  const headerMeasureRef = useRef<HTMLDivElement>(null);
  const patientMeasureRef = useRef<HTMLDivElement>(null);
  const footerMeasureRef = useRef<HTMLDivElement>(null);
  const blockMeasureRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const [pageIndices, setPageIndices] = useState<number[][]>([
    [...blocks.map((_, i) => i)],
  ]);
  const [currentPage, setCurrentPage] = useState(1);
  const [headerPagesHint, setHeaderPagesHint] = useState(HEADER_MEASURE_PAGES);

  useEffect(() => {
    setHeaderPagesHint(HEADER_MEASURE_PAGES);
  }, [paperSize]);

  const setBlockRef = useCallback((id: string, el: HTMLDivElement | null) => {
    if (el) blockMeasureRefs.current.set(id, el);
    else blockMeasureRefs.current.delete(id);
  }, []);

  const remeasure = useCallback(() => {
    if (blocks.length === 0) {
      setPageIndices([[]]);
      return;
    }

    const refsReady = blocks.every((b) => blockMeasureRefs.current.has(b.id));
    if (!refsReady) return;

    const pageInnerHeight = getClinicalPageContentHeightPx(paperSize);
    const headerHeight = readClinicalChromeHeight(headerMeasureRef.current);
    const patientHeight = patientBlock
      ? readClinicalChromeHeight(patientMeasureRef.current)
      : 0;
    const footerHeight = readClinicalChromeHeight(footerMeasureRef.current);

    const blockHeights = blocks.map((b) =>
      readClinicalBlockHeight(blockMeasureRefs.current.get(b.id)),
    );

    const nextPages = paginateClinicalRecordBlocks(
      blockHeights,
      pageInnerHeight,
      headerHeight,
      footerHeight,
      patientHeight,
    );

    const nextHint = Math.max(HEADER_MEASURE_PAGES, nextPages.length);
    setHeaderPagesHint((prev) => (prev === nextHint ? prev : nextHint));
    setPageIndices(nextPages);
    setCurrentPage((p) => Math.min(p, Math.max(1, nextPages.length)));
  }, [blocks, patientBlock, paperSize, headerPagesHint]);

  useLayoutEffect(() => {
    remeasure();
    const id = requestAnimationFrame(() => {
      remeasure();
    });
    return () => cancelAnimationFrame(id);
  }, [remeasure, blocks.length]);

  useLayoutEffect(() => {
    const root = measureRootRef.current;
    if (!root || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(() => {
      remeasure();
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, [remeasure]);

  const totalPages = pageIndices.length;
  const activePage = Math.min(currentPage, totalPages);
  const isA5 = paperSize === "a5";

  return (
    <>
      {totalPages > 1 ? (
        <div
          className={`clinical-record-preview-toolbar mb-2 flex shrink-0 items-center justify-center gap-2 px-2 pt-2 print:hidden ${
            embedded ? "py-1" : ""
          }`}
        >
          <button
            type="button"
            disabled={activePage <= 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-outline-variant bg-surface-container-lowest p-2 text-on-surface transition-colors hover:border-outline disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Página anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[7.5rem] text-center text-sm font-medium text-on-surface">
            Página {activePage} de {totalPages}
          </span>
          <button
            type="button"
            disabled={activePage >= totalPages}
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-outline-variant bg-surface-container-lowest p-2 text-on-surface transition-colors hover:border-outline disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Próxima página"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      <div
        className={
          embedded
            ? "clinical-record-preview-pages flex min-h-0 flex-1 flex-col items-center overflow-x-hidden print:overflow-visible"
            : "clinical-record-preview-pages flex min-h-0 flex-1 flex-col items-center overflow-y-auto print:overflow-visible"
        }
      >
        <DocumentPaperFrame paperSize={paperSize}>
        <div
          className={`clinical-record-print-root relative flex w-full flex-col items-center gap-4 uppercase print:gap-0 ${
            isA5 ? "clinical-record-a5" : ""
          }`}
          id={capturePrintRoot ? "clinical-record-print-root" : undefined}
        >
          {/* Medição off-screen — mesma largura/tipografia da folha (dentro do print-root) */}
          <div
            ref={measureRootRef}
            aria-hidden="true"
            data-pdf-exclude="true"
            className="pointer-events-none fixed top-0 -left-[10000px] z-[-1] w-[var(--clinical-page-max-w)] opacity-0 print:hidden"
          >
            <div ref={headerMeasureRef}>
              {renderHeader(1, headerPagesHint)}
            </div>
            {patientBlock ? (
              <div ref={patientMeasureRef}>{patientBlock}</div>
            ) : null}
            {blocks.map((block) => (
              <div
                key={block.id}
                ref={(el) => setBlockRef(block.id, el)}
                className="clinical-block"
              >
                {block.node}
              </div>
            ))}
            <div ref={footerMeasureRef}>{renderFooter()}</div>
          </div>

          {pageIndices.map((indices, pageIdx) => {
            const pageNumber = pageIdx + 1;
            const isFirst = pageIdx === 0;
            const visibleOnScreen = activePage === pageNumber;

            if (!capturePrintRoot && !visibleOnScreen) {
              return null;
            }

            return (
              <ClinicalRecordPreviewPage
                key={`page-${pageNumber}`}
                pageNumber={pageNumber}
                visibleOnScreen={visibleOnScreen}
              >
                {watermark}
                <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden">
                  <div className="shrink-0">
                    {renderHeader(pageNumber, totalPages)}
                  </div>
                  {isFirst ? (
                    <div className="shrink-0">{patientBlock}</div>
                  ) : null}
                  <div className="min-h-0 flex-1 overflow-hidden">
                    {indices.map((blockIndex) => {
                      const block = blocks[blockIndex];
                      if (!block) return null;
                      return <div key={block.id}>{block.node}</div>;
                    })}
                  </div>
                  {pageNumber === totalPages ? (
                    <div className="shrink-0">{renderFooter()}</div>
                  ) : null}
                </div>
              </ClinicalRecordPreviewPage>
            );
          })}
        </div>
        </DocumentPaperFrame>
      </div>
    </>
  );
}
