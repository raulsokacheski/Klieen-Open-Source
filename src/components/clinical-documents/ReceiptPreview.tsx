"use client";

import { useEffect } from "react";
import { DocumentPaperFrame } from "@/components/clinical-documents/DocumentPaperFrame";
import DocumentHeader from "@/components/clinical-documents/DocumentHeader";
import { formatCityAndDate } from "@/lib/clinical-documents/format/declaration-format";
import { formatCurrencyDisplay } from "@/lib/clinical-documents/format/receipt-format";
import { resolveSignatureFromHeader } from "@/lib/clinical-documents/mappers/document-header-resolver";
import {
  resolveReceiptPrintPaperSize,
  type ReceiptPayload,
} from "@/lib/clinical-documents/types/receipt";

type ReceiptPreviewProps = {
  data: ReceiptPayload;
};

function ReceiptVia({
  data,
  viaLabel,
}: {
  data: ReceiptPayload;
  viaLabel?: string;
}) {
  const signature = resolveSignatureFromHeader(data.header);
  const professionalName = signature.name;
  const registration = signature.registration;
  const showWatermark = professionalName || registration;
  const amountDisplay = formatCurrencyDisplay(data.amount);

  return (
    <article className="receipt-via-block relative bg-white p-6 text-black">
      {showWatermark ? (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
        >
          <div className="rotate-[-25deg] text-center font-bold uppercase tracking-widest text-black opacity-[0.06] select-none">
            {professionalName ? (
              <p className="text-4xl leading-tight">{professionalName}</p>
            ) : null}
            {registration ? (
              <p
                className={
                  professionalName
                    ? "mt-2 text-2xl leading-tight"
                    : "text-4xl leading-tight"
                }
              >
                {registration}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {viaLabel ? (
        <p className="mb-2 text-right text-[10px] font-semibold uppercase tracking-wide text-black/50">
          {viaLabel}
        </p>
      ) : null}

      <DocumentHeader header={data.header} />

      <h2 className="mb-4 text-center text-sm font-bold uppercase tracking-wide">
        Recibo
      </h2>

      <div className="space-y-3 text-sm leading-relaxed">
        <p>
          <span className="font-semibold">Recebi de: </span>
          {data.payerName.trim() || "—"}
          {data.payerCpf?.trim() ? (
            <span className="tabular-nums"> — CPF: {data.payerCpf.trim()}</span>
          ) : null}
        </p>

        <p>
          <span className="font-semibold">A importância de: </span>
          <span className="tabular-nums">{amountDisplay || "R$ 0,00"}</span>
        </p>

        {data.amountInWords.trim() ? (
          <p className="text-justify text-[13px] italic text-black/85">
            ({data.amountInWords.trim()})
          </p>
        ) : null}

        <p>
          <span className="font-semibold">Referente a: </span>
          {data.description.trim() || "—"}
        </p>
      </div>

      <div className="document-print-footer mt-8 space-y-4 text-sm">
        <p className="text-right">
          {formatCityAndDate(data.footer.city, data.footer.date)}
        </p>

        <div className="pt-6">
          <div className="mx-auto max-w-sm text-center">
            {professionalName ? (
              <p className="text-[11px] font-medium uppercase tracking-wide text-black/70">
                {professionalName}
              </p>
            ) : null}
            {registration ? (
              <p className="mt-0.5 text-[10px] text-black/55">
                {registration}
              </p>
            ) : null}
            <div
              className={`mx-auto max-w-xs border-t border-black/80 pt-1 text-center text-[10px] text-black/50 ${
                professionalName || registration ? "mt-4" : ""
              }`}
            >
              Assinatura
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

export default function ReceiptPreview({ data }: ReceiptPreviewProps) {
  const twoCopies = data.copies === 2;
  const printPaperSize = resolveReceiptPrintPaperSize(data);
  const isA5 = printPaperSize === "a5";

  useEffect(() => {
    document.documentElement.dataset.paperSize = printPaperSize;
    return () => {
      delete document.documentElement.dataset.paperSize;
    };
  }, [printPaperSize]);

  return (
    <div className="flex min-h-0 flex-1 items-start justify-center bg-slate-100 p-4 xl:sticky xl:top-0 xl:max-h-[calc(100vh-2rem)] xl:overflow-y-auto print:static print:max-h-none print:overflow-visible print:bg-white print:p-0">
      <DocumentPaperFrame paperSize={printPaperSize}>
      <div
        id="receipt-print-root"
        data-paper-size={printPaperSize}
        className={`relative w-full bg-white shadow-lg print:shadow-none ${
          twoCopies
            ? "receipt-two-copies"
            : isA5
              ? "min-h-[210mm]"
              : "min-h-[297mm]"
        }`}
      >
        <ReceiptVia data={data} viaLabel={twoCopies ? "1ª via" : undefined} />

        {twoCopies ? (
          <>
            <div
              className="receipt-via-separator flex items-center gap-2 border-y border-dashed border-black/30 bg-slate-50 px-4 py-2 text-center text-[10px] uppercase tracking-wider text-black/45 print:bg-white"
              aria-hidden
            >
              <span className="h-px flex-1 bg-black/20" />
              corte aqui
              <span className="h-px flex-1 bg-black/20" />
            </div>
            <ReceiptVia data={data} viaLabel="2ª via" />
          </>
        ) : null}
      </div>
      </DocumentPaperFrame>
    </div>
  );
}
