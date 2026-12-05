"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  mmToPx,
  PAPER_SIZE_MM,
} from "@/lib/clinical-documents/clinical-record/page-dimensions";

type DocumentPaperFrameProps = {
  paperSize?: "a4" | "a5";
  children: ReactNode;
  className?: string;
};

/**
 * Renderiza a folha na largura real (210mm / 148mm) e reduz com scale no ecrã
 * para caber no contentor. Impressão e captura de PDF usam o print-root filho,
 * sem o transform.
 */
export function DocumentPaperFrame({
  paperSize = "a4",
  children,
  className = "",
}: DocumentPaperFrameProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const { width: widthMm, height: heightMm } = PAPER_SIZE_MM[paperSize];
  const [scale, setScale] = useState(1);
  const [paperHeightPx, setPaperHeightPx] = useState(() => mmToPx(heightMm));

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const paper = paperRef.current;
    if (!viewport || !paper) return;

    const update = () => {
      const paperPx = mmToPx(widthMm);
      const available = viewport.clientWidth;
      const nextScale =
        paperPx > 0 && available > 0 ? Math.min(1, available / paperPx) : 1;
      setScale((prev) => (Math.abs(prev - nextScale) < 0.002 ? prev : nextScale));

      const nextH = paper.offsetHeight;
      if (nextH > 0) {
        setPaperHeightPx((prev) => (Math.abs(prev - nextH) < 1 ? prev : nextH));
      }
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(viewport);
    observer.observe(paper);
    return () => observer.disconnect();
  }, [widthMm, heightMm]);

  const scaled = scale < 0.999;
  /** Largura em px (mesmo critério do scale) — evita clip do logo à direita
   *  quando o browser interpreta `mm` diferente de `96dpi`. */
  const paperWidthPx = mmToPx(widthMm);
  const paperMinHeightPx = mmToPx(heightMm);

  return (
    <div
      ref={viewportRef}
      className={`document-paper-frame-viewport flex w-full justify-center print:contents ${className}`}
    >
      <div
        className={`document-paper-frame-slot relative print:contents ${
          scaled ? "overflow-hidden" : ""
        }`}
        style={
          scaled
            ? {
                width: Math.ceil(paperWidthPx * scale),
                height: Math.ceil(paperHeightPx * scale),
              }
            : undefined
        }
      >
        <div
          ref={paperRef}
          className="document-paper-frame-paper origin-top-left print:!transform-none"
          style={{
            width: paperWidthPx,
            minHeight: paperMinHeightPx,
            transform: scaled ? `scale(${scale})` : undefined,
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
