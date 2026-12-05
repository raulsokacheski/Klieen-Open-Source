"use client";

import { useRef, useState } from "react";
import { resolvePublicAssetUrl } from "@/lib/clinical-documents/pdf/resolve-public-asset-url";

type LogoShape = "horizontal" | "square" | "vertical" | "unknown";

export type PrescriptionLogoSize = "document" | "compact";

/** Formato detectado por URL — evita reset e re-flash com imagem em cache. */
const shapeByUrl = new Map<string, LogoShape>();

function detectLogoShape(width: number, height: number): LogoShape {
  if (width <= 0 || height <= 0) return "unknown";

  const ratio = width / height;
  if (ratio >= 1.25) return "horizontal";
  if (ratio <= 0.8) return "vertical";
  return "square";
}

function resolveShape(logoUrl: string, detection: { url: string; shape: LogoShape } | null): LogoShape {
  const trimmed = logoUrl.trim();
  if (!trimmed) return "unknown";

  const cached = shapeByUrl.get(trimmed);
  if (cached) return cached;

  if (detection?.url === trimmed) return detection.shape;

  return "unknown";
}

/** document = receita/declaração/recibo; compact = ficha e campo do formulário.
 *  Tamanho de papel. No ecrã a folha inteira é reduzida por DocumentPaperFrame. */
const containerClass: Record<
  LogoShape,
  Record<PrescriptionLogoSize, string>
> = {
  horizontal: {
    document: "h-20 w-[14rem]",
    compact: "h-14 w-[10.5rem]",
  },
  square: {
    document: "h-20 w-20",
    compact: "h-16 w-16",
  },
  vertical: {
    document: "h-24 w-[5.5rem]",
    compact: "h-[4.5rem] w-14",
  },
  unknown: {
    document: "h-20 w-[14rem]",
    compact: "h-16 w-16",
  },
};

type PrescriptionLogoProps = {
  logoUrl: string;
  /** document = receita e declaração; compact = prévia no formulário */
  size?: PrescriptionLogoSize;
};

export default function PrescriptionLogo({
  logoUrl,
  size = "document",
}: PrescriptionLogoProps) {
  /** Legado Supabase Cloud → /api/media (mesmo arquivo no Coolify). */
  const trimmedUrl = resolvePublicAssetUrl(logoUrl).trim();
  const [detection, setDetection] = useState<{
    url: string;
    shape: LogoShape;
  } | null>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  const shape = resolveShape(trimmedUrl, detection);
  const failed = Boolean(trimmedUrl && failedUrl === trimmedUrl);

  const applyDetectedShape = (url: string, detected: LogoShape) => {
    shapeByUrl.set(url, detected);
    setDetection({ url, shape: detected });
    if (failedUrl === url) setFailedUrl(null);
  };

  const measureFromImage = (img: HTMLImageElement, url: string) => {
    if (!url || img.naturalWidth <= 0) return;

    const detected = detectLogoShape(img.naturalWidth, img.naturalHeight);
    if (shapeByUrl.get(url) !== detected) {
      applyDetectedShape(url, detected);
    }
  };

  const boxClass = containerClass[shape][size];

  const placeholder = (
    <div
      className={`flex shrink-0 items-center justify-center border border-dashed border-slate-300 text-[10px] text-slate-400 ${boxClass}`}
    >
      Logo
    </div>
  );

  if (!trimmedUrl || failed) {
    return placeholder;
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden ${boxClass}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={(img) => {
          imgRef.current = img;
          if (img) measureFromImage(img, trimmedUrl);
        }}
        key={trimmedUrl}
        src={trimmedUrl}
        alt="Logo"
        className="max-h-full max-w-full object-contain object-center"
        onLoad={(event) => measureFromImage(event.currentTarget, trimmedUrl)}
        onError={() => setFailedUrl(trimmedUrl)}
      />
    </div>
  );
}
