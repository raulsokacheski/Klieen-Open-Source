import { useEffect } from "react";
import { DocumentPaperFrame } from "@/components/clinical-documents/DocumentPaperFrame";
import DocumentHeader from "@/components/clinical-documents/DocumentHeader";
import { formatCityAndDate } from "@/lib/clinical-documents/format/declaration-format";
import { resolveSignatureFromHeader } from "@/lib/clinical-documents/mappers/document-header-resolver";
import {
  isOpticalResponsibilityDeclaration,
  type DeclarationPayload,
} from "@/lib/clinical-documents/types/declaration";

type DeclarationPreviewProps = {
  data: DeclarationPayload;
  hideAttendance?: boolean;
  primarySectionLabel?: string;
  secondarySectionLabel?: string;
};

export default function DeclarationPreview({
  data,
  hideAttendance = false,
  primarySectionLabel = "Declaração",
  secondarySectionLabel = "Comparecimento",
}: DeclarationPreviewProps) {
  const paperSize = data.paperSize === "a5" ? "a5" : "a4";
  const isA5 = paperSize === "a5";
  const isTermo = isOpticalResponsibilityDeclaration(data);
  const hideAttendanceSection = hideAttendance || isTermo;
  const signature = resolveSignatureFromHeader(data.header);
  const professionalName = signature.name;
  const registration = signature.registration;
  const professionalTitle = data.header.professionalTitle?.trim() || "";
  const showWatermark = professionalName || registration;

  useEffect(() => {
    document.documentElement.dataset.paperSize = paperSize;
    return () => {
      delete document.documentElement.dataset.paperSize;
    };
  }, [paperSize]);

  return (
    <div className="flex min-h-0 flex-1 items-start justify-center bg-slate-100 p-4 xl:sticky xl:top-0 xl:max-h-[calc(100vh-2rem)] xl:overflow-y-auto print:static print:max-h-none print:overflow-visible print:bg-white print:p-0">
      <DocumentPaperFrame paperSize={paperSize}>
      <div
        id="declaration-print-root"
        data-paper-size={paperSize}
        className={`relative flex w-full flex-col bg-white p-6 text-black shadow-lg print:shadow-none ${
          isA5 ? "min-h-[210mm]" : "min-h-[297mm]"
        }`}
      >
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

        <DocumentHeader header={data.header} />

        <h2 className="mb-4 text-center text-sm font-bold uppercase tracking-wide">
          {data.title || (isTermo ? "Termo de declaração de prescrição" : "Declaração de Comparecimento")}
        </h2>

        <p className="mb-4 border-b border-black pb-2 text-sm">
          <span className="font-semibold">Paciente: </span>
          {data.patient.fullName || "—"}
        </p>

        <div className="space-y-4 text-sm leading-relaxed">
          {!isTermo ? (
            <div>
              <p className="mb-1 text-xs font-bold uppercase tracking-wide">
                {primarySectionLabel}
              </p>
              <p className="whitespace-pre-wrap text-justify">
                {data.declarationText || "\u00a0"}
              </p>
            </div>
          ) : (
            <p className="whitespace-pre-wrap text-justify">
              {data.declarationText || "\u00a0"}
            </p>
          )}

          {!hideAttendanceSection ? (
            <div>
              <p className="mb-1 text-xs font-bold uppercase tracking-wide">
                {secondarySectionLabel}
              </p>
              <p className="whitespace-pre-wrap text-justify">
                {data.attendanceText || "\u00a0"}
              </p>
            </div>
          ) : null}
        </div>

        <div className="document-print-footer mt-auto space-y-4 pt-8 text-sm">
          <p className="text-right">
            {formatCityAndDate(data.footer.city, data.footer.date)}
          </p>

          {isTermo ? (
            <div className="space-y-10 pt-6">
              <div className="mx-auto max-w-sm text-center">
                <div className="mx-auto max-w-xs border-t border-black/80 pt-1 text-center text-[10px] text-black/50">
                  Assinatura do(a) Solicitante
                </div>
                <p className="mt-3 text-xs text-black/70">
                  <span className="font-semibold">RG/CPF: </span>
                  {data.solicitanteDocument?.trim() || "________"}
                </p>
              </div>

              <div className="mx-auto max-w-sm text-center">
                {professionalName ? (
                  <p className="text-[11px] font-medium uppercase tracking-wide text-black/70">
                    {professionalName}
                  </p>
                ) : (
                  <div className="mx-auto max-w-xs border-t border-black/80" />
                )}
                {professionalTitle ? (
                  <p className="mt-0.5 text-[10px] text-black/55">{professionalTitle}</p>
                ) : null}
                {registration ? (
                  <p className="mt-0.5 text-[10px] text-black/55">{registration}</p>
                ) : null}
                {!professionalName ? (
                  <p className="mt-1 text-[10px] text-black/50">Profissional</p>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="pt-8">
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
          )}
        </div>
      </div>
      </DocumentPaperFrame>
    </div>
  );
}
