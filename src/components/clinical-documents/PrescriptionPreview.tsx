import { useEffect, useRef } from "react";
import { DocumentPaperFrame } from "@/components/clinical-documents/DocumentPaperFrame";
import DocumentHeader from "@/components/clinical-documents/DocumentHeader";
import { formatCityAndDate } from "@/lib/clinical-documents/format/declaration-format";
import { formatEyeCell, formatSphericalDisplay } from "@/lib/clinical-documents/format/prescription-format";
import { resolveSignatureFromHeader } from "@/lib/clinical-documents/mappers/document-header-resolver";
import {
  resolveGlassesOnlyForNear,
  resolveNearAdd,
  resolveEffectiveNearMode,
  prescriptionHasNearSection,
  syncNearCylinderAxisFromFar,
} from "@/lib/clinical-documents/format/prescription-near";
import type {
  EyeRow,
  NearAdd,
  PrescriptionDnpDp,
  PrescriptionPayload,
  PrescriptionTable,
} from "@/lib/clinical-documents/types/prescription";
import { prescriptionShowsDnpColumn } from "@/lib/clinical-documents/types/prescription";

type PrescriptionPreviewProps = {
  data: PrescriptionPayload;
};

function resolveDnpCellValue(
  field: keyof EyeRow,
  row: EyeRow,
  options?: {
    hideDnp?: boolean;
    dnpDp?: PrescriptionDnpDp;
  },
): string {
  if (field !== "dnp") {
    return formatEyeCell(field, row[field]);
  }
  if (options?.hideDnp) return "";
  if (options?.dnpDp?.toMeasure) return "A medir";
  return formatEyeCell("dnp", row.dnp);
}

function EyeTable({
  title,
  table,
  hideDnp = false,
  dnpDp,
}: {
  title: string;
  table: PrescriptionTable;
  hideDnp?: boolean;
  dnpDp?: PrescriptionDnpDp;
}) {
  const allColumns: { key: keyof EyeRow; label: string }[] = [
    { key: "spherical", label: "Esférico" },
    { key: "cylindrical", label: "Cilíndrico" },
    { key: "axis", label: "Eixo" },
    { key: "dnp", label: "DNP" },
  ];
  const columns = hideDnp
    ? allColumns.filter((col) => col.key !== "dnp")
    : allColumns;

  const rows: { label: string; data: EyeRow }[] = [
    { label: "O.D.", data: table.od },
    { label: "O.E.", data: table.oe },
  ];

  return (
    <div className="mb-4">
      <h3 className="mb-1 text-center text-sm font-bold uppercase tracking-wide">
        {title}
      </h3>
      <table className="mx-auto w-auto border-collapse border border-black text-[11px]">
        <thead>
          <tr>
            <th className="w-[4.5rem] border border-black bg-white px-0.5 py-0.5" />
            {columns.map((col) => (
              <th
                key={col.key}
                className="w-[6.5rem] border border-black bg-white px-0.5 py-0.5 text-center font-semibold leading-tight"
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <td className="w-[4.5rem] border border-black px-0.5 py-0.5 text-center font-semibold">
                {row.label}
              </td>
              {columns.map((col) => (
                <td
                  key={col.key}
                  className="h-6 w-[6.5rem] border border-black px-0.5 py-0.5 text-center tabular-nums"
                >
                  {resolveDnpCellValue(col.key, row.data, { hideDnp, dnpDp }) ||
                    "\u00a0"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AddTable({ add }: { add: NearAdd }) {
  const rows: { label: string; value: string }[] = add.separateEyes
    ? [
        { label: "O.D.", value: add.od },
        { label: "O.E.", value: add.oe },
      ]
    : [{ label: "AO", value: add.ao || add.od || add.oe }];

  return (
    <div className="mb-4">
      <h3 className="mb-1 text-center text-sm font-bold uppercase tracking-wide">
        Para Perto — ADD (Adição)
      </h3>
      <table className="mx-auto w-auto border-collapse border border-black text-[11px]">
        <thead>
          <tr>
            <th className="w-[4.5rem] border border-black bg-white px-0.5 py-0.5" />
            <th className="w-[6.5rem] border border-black bg-white px-0.5 py-0.5 text-center font-semibold">
              ADD
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <td className="w-[4.5rem] border border-black px-0.5 py-0.5 text-center font-semibold">
                {row.label}
              </td>
              <td className="h-6 w-[6.5rem] border border-black px-0.5 py-0.5 text-center tabular-nums">
                {formatSphericalDisplay(row.value) || "\u00a0"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function PrescriptionPreview({ data }: PrescriptionPreviewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const paperSize = data.paperSize === "a5" ? "a5" : "a4";
  const isA5 = paperSize === "a5";
  const glassesOnlyForNear = resolveGlassesOnlyForNear(data);
  const showDnpColumn = prescriptionShowsDnpColumn(data);
  const nearMode = resolveEffectiveNearMode(data);

  useEffect(() => {
    document.documentElement.dataset.paperSize = paperSize;
    return () => {
      delete document.documentElement.dataset.paperSize;
    };
  }, [paperSize]);

  /** Evita preview “em branco” se o scroll ficou no rodapé vazio do papel A4. */
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [nearMode, glassesOnlyForNear, paperSize]);

  const signature = resolveSignatureFromHeader(data.header);
  const professionalName = signature.name;
  const registration = signature.registration;
  const showWatermark = professionalName || registration;

  return (
    <div
      ref={scrollRef}
      className="flex min-h-0 flex-1 items-start justify-center bg-slate-100 p-4 xl:sticky xl:top-0 xl:max-h-[calc(100vh-2rem)] xl:overflow-y-auto print:static print:max-h-none print:overflow-visible print:bg-white print:p-0"
    >
      <DocumentPaperFrame paperSize={paperSize}>
      <div
        id="prescription-print-root"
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

        <div className="mb-4 border-b border-black/80 pb-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-black/55">
            Paciente
          </p>
          <p className="mt-0.5 text-sm font-semibold leading-snug">
            {data.patient.fullName || "—"}
          </p>
        </div>

        {!glassesOnlyForNear ? (
          <EyeTable
            title="Para Longe"
            table={data.far}
            hideDnp={!showDnpColumn}
            dnpDp={data.dnpDp}
          />
        ) : null}
        {prescriptionHasNearSection(data) ? (
          nearMode === "add" ? (
            <AddTable
              add={resolveNearAdd(
                data as PrescriptionPayload & {
                  nearDd?: NearAdd;
                },
              )}
            />
          ) : (
            <EyeTable
              title="Para Perto"
              table={
                glassesOnlyForNear
                  ? data.near
                  : syncNearCylinderAxisFromFar(data.near, data.far)
              }
              hideDnp={!showDnpColumn}
              dnpDp={data.dnpDp}
            />
          )
        ) : null}

        <div className="document-print-footer mt-auto space-y-4 pt-4 text-sm">
          <div>
            <p className="mb-1 font-semibold">Observação:</p>
            <p className="min-h-[3rem] whitespace-pre-wrap border border-black p-2 text-xs leading-relaxed">
              {data.footer.observation || "\u00a0"}
            </p>
          </div>

          <p className="text-right">
            {formatCityAndDate(data.footer.city, data.footer.date, " ")}
          </p>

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
        </div>
      </div>
      </DocumentPaperFrame>
    </div>
  );
}

