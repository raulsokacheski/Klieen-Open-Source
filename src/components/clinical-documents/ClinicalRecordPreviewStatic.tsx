import React from "react";
import { DocumentPaperFrame } from "@/components/clinical-documents/DocumentPaperFrame";
import { ClinicalRecordPageHeader } from "@/components/clinical-documents/clinical-record/ClinicalRecordPageHeader";
import { ClinicalRecordPatientPrint } from "@/components/clinical-documents/clinical-record/ClinicalRecordPatientPrint";
import { ClinicalRecordIopPrint } from "@/components/clinical-documents/clinical-record/ClinicalRecordIopPrint";
import { ClinicalRecordPreviewPage } from "@/components/clinical-documents/clinical-record/ClinicalRecordPreviewPage";
import {
  ClinicalRecordPrintCell,
  clinicalPreviewTableCellClass,
  clinicalPreviewTableCellDisplay,
  isClinicalPreviewTableCellEmpty,
} from "@/components/clinical-documents/clinical-record/ClinicalRecordPrintCell";
import { ClinicalRecordDnpDpPrint } from "@/components/clinical-documents/clinical-record/ClinicalRecordDnpDpPrint";
import { ClinicalRecordSignatureFooter } from "@/components/clinical-documents/clinical-record/ClinicalRecordSignatureFooter";
import { resolveSignatureFromHeader } from "@/lib/clinical-documents/mappers/document-header-resolver";
import {
  formatSnellenWithModifier,
  normalizeJaegerInput,
  splitSnellenAndModifier,
} from "@/lib/clinical-documents/format/visual-acuity-format";
import { formatEyeCell } from "@/lib/clinical-documents/format/prescription-format";
import { resolveEffectiveNearMode } from "@/lib/clinical-documents/format/prescription-near";
import { ClinicalRecordAddPrintTable } from "@/components/clinical-documents/clinical-record/ClinicalRecordAddPrintTable";
import { ClinicalRecordRefractionAcuityPairPrint } from "@/components/clinical-documents/clinical-record/ClinicalRecordRefractionAcuityPrint";
import {
  LENSES_IN_USE_OPTIONS,
  formatLastExamRecency,
  formatVisualAcuityOptotype,
  isClinicalSectionEnabled,
  normalizeClinicalDnpDp,
  normalizeClinicalRecordSections,
  normalizeLensesInUseOption,
  normalizeVisualAcuityNotation,
  type ClinicalRecordPayload,
  type LensesInUse,
  type VisualAcuityEye,
  type VisualAcuityNotation,
  type VisualAcuityPair,
} from "@/lib/clinical-documents/types/clinical-record";
import { OphthalmicExamPrintPage } from "@/components/clinical-documents/OphthalmicExamPrintPage";
import { ophthalmicExamFromLegacy } from "@/lib/clinical-documents/types/ophthalmic-exam";
import type { EyeRow, PrescriptionTable } from "@/lib/clinical-documents/types/prescription";

type ClinicalRecordPreviewProps = {
  data: ClinicalRecordPayload;
};

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="clinical-section-title mb-0.5 text-[9px] font-bold uppercase tracking-wide text-black">
      {children}
    </h3>
  );
}

function CellText({
  text,
  lines = 1,
}: {
  text: string;
  lines?: 1 | 2 | 3 | 4 | 6;
}) {
  return <ClinicalRecordPrintCell text={text} lines={lines} />;
}

function LensesInUsePrint({ selected }: { selected: LensesInUse }) {
  const current = normalizeLensesInUseOption(selected);
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
      {LENSES_IN_USE_OPTIONS.map((option) => {
        const checked = current === option.id;
        return (
          <span
            key={option.id}
            className="clinical-text inline-flex items-center gap-0.5 text-[8px] leading-none"
          >
            <span
              className={`inline-flex h-2.5 w-2.5 shrink-0 items-center justify-center border border-black text-[7px] ${
                checked ? "font-bold" : ""
              }`}
              aria-hidden
            >
              {checked ? "✓" : ""}
            </span>
            {option.label}
          </span>
        );
      })}
    </div>
  );
}

type RefractionTableDnpMode = "show" | "hide" | "to_measure";

function RefractionTable({
  title,
  table,
  dnpMode = "hide",
  dnpOd,
  dnpOe,
}: {
  title: string;
  table: PrescriptionTable;
  dnpMode?: RefractionTableDnpMode;
  dnpOd?: string;
  dnpOe?: string;
}) {
  const baseColumns: { key: keyof EyeRow; label: string }[] = [
    { key: "spherical", label: "Esf." },
    { key: "cylindrical", label: "Cil." },
    { key: "axis", label: "Eixo" },
  ];
  const columns: { key: keyof EyeRow; label: string }[] =
    dnpMode === "hide"
      ? baseColumns
      : [...baseColumns, { key: "dnp", label: "DNP" }];

  const rows: { label: string; data: EyeRow }[] = [
    { label: "OD", data: table.od },
    { label: "OE", data: table.oe },
  ];

  return (
    <div className="min-w-0 flex-1">
      <p className="clinical-subtitle mb-0.5 text-center text-[8px] font-semibold uppercase">
        {title}
      </p>
      <table className="clinical-table w-full border-collapse border border-black text-[8px]">
        <thead>
          <tr>
            <th className="w-7 border border-black px-0.5 py-0" />
            {columns.map((col) => (
              <th
                key={col.key}
                className="border border-black px-0.5 py-0 text-center font-semibold leading-none"
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <td className="border border-black px-0.5 py-0 text-center font-semibold leading-none">
                {row.label}
              </td>
              {columns.map((col) => {
                const raw =
                  col.key === "dnp"
                    ? dnpMode === "to_measure"
                      ? "A medir"
                      : formatEyeCell(
                          "dnp",
                          row.label === "OD"
                            ? (dnpOd ?? row.data.dnp)
                            : (dnpOe ?? row.data.dnp),
                        )
                    : formatEyeCell(col.key, row.data[col.key]);
                const empty = isClinicalPreviewTableCellEmpty(raw);
                return (
                  <td
                    key={col.key}
                    className={clinicalPreviewTableCellClass(empty)}
                  >
                    {clinicalPreviewTableCellDisplay(raw)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function VisualAcuityTable({
  title,
  pair,
  notation = "snellen_20",
  variant = "far",
}: {
  title: string;
  pair: VisualAcuityPair;
  notation?: VisualAcuityNotation;
  variant?: "far" | "near";
}) {
  const isJaeger = notation === "jaeger";
  const columns: { key: keyof VisualAcuityEye; label: string }[] = [
    { key: "sc", label: "SC" },
    { key: "cc", label: "CC" },
    ...(variant === "far" ? [{ key: "ph" as const, label: "PH" }] : []),
  ];

  const emptyEye: VisualAcuityEye = {
    sc: "",
    scMod: "",
    cc: "",
    ccMod: "",
    ph: "",
    j: "",
  };

  const displaySnellen = (base: string, mod?: string) => {
    if (mod?.trim()) return formatSnellenWithModifier(base, mod);
    const split = splitSnellenAndModifier(base);
    return formatSnellenWithModifier(split.base, split.mod);
  };
  const rows: { label: string; data: VisualAcuityEye }[] = [
    { label: "OD", data: pair.od },
    { label: "OE", data: pair.oe },
    { label: "AO", data: pair.ao ?? emptyEye },
  ];

  return (
    <div className="min-w-0 flex-1">
      <p className="clinical-subtitle mb-0.5 text-center text-[8px] font-semibold uppercase">
        {title}
      </p>
      <table className="clinical-table w-full border-collapse border border-black text-[8px]">
        <thead>
          <tr>
            <th className="w-7 border border-black px-0.5 py-0" />
            {columns.map((col) => (
              <th
                key={col.key}
                className="border border-black px-0.5 py-0 text-center font-semibold leading-none"
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <td className="border border-black px-0.5 py-0 text-center font-semibold leading-none">
                {row.label}
              </td>
              {columns.map((col) => {
                const raw =
                  row.label === "AO" && col.key === "ph"
                    ? ""
                    : isJaeger
                      ? normalizeJaegerInput(row.data[col.key]).toUpperCase()
                      : col.key === "sc"
                        ? displaySnellen(row.data.sc, row.data.scMod)
                        : col.key === "cc"
                          ? displaySnellen(row.data.cc, row.data.ccMod)
                          : row.data[col.key];
                const empty = isClinicalPreviewTableCellEmpty(raw);
                return (
                  <td
                    key={col.key}
                    className={clinicalPreviewTableCellClass(empty)}
                  >
                    {clinicalPreviewTableCellDisplay(raw)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Versão server-side: todas as páginas visíveis (sem paginação interativa). */
export function ClinicalRecordPreviewStatic({
  data,
}: ClinicalRecordPreviewProps) {
  const sections = normalizeClinicalRecordSections(data.sections);
  const show = (id: Parameters<typeof isClinicalSectionEnabled>[1]) =>
    isClinicalSectionEnabled(sections, id);

  const dnpDp = normalizeClinicalDnpDp(data.dnpDp);
  const ophthalmicExam = ophthalmicExamFromLegacy(
    data.ophthalmicExam ??
      (data.exam as Parameters<typeof ophthalmicExamFromLegacy>[0]),
  );
  const isA5 = data.paperSize === "a5";
  const signature = resolveSignatureFromHeader(data.header);
  const professionalName = data.header.professionalName.trim();
  const registration = data.header.registration.trim();
  const showWatermark = professionalName || registration;
  const printHeader = data.header;
  const addendumReason = data.addendumMeta?.reason?.trim();

  const watermark = showWatermark ? (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
    >
      <div className="rotate-[-25deg] text-center font-bold uppercase tracking-widest text-black opacity-[0.05] select-none">
        {professionalName ? (
          <p className="text-3xl leading-tight">{professionalName}</p>
        ) : null}
        {registration ? (
          <p className="mt-1 text-xl leading-tight">{registration}</p>
        ) : null}
      </div>
    </div>
  ) : null;

  const pageHeader = () => (
    <ClinicalRecordPageHeader
      pageNumber={1}
      totalPages={1}
      showPagination={false}
      header={printHeader}
      showLogo={show("logo")}
      showProfessionalHeader={show("header")}
      showFooterMeta={show("footer")}
      city={data.footer.city}
      date={data.footer.date}
    />
  );

  const patientBlock = show("patient") ? (
    <ClinicalRecordPatientPrint patient={data.patient} />
  ) : null;

  return (
        <DocumentPaperFrame paperSize={isA5 ? "a5" : "a4"}>
        <div
          id="clinical-record-print-root"
          className={`clinical-record-print-root flex w-full flex-col items-center gap-0 uppercase ${
            isA5 ? "clinical-record-a5" : ""
          }`}
        >
          <ClinicalRecordPreviewPage
            pageNumber={1}
            visibleOnScreen
          >
            {watermark}

            <div className="relative z-10 flex min-h-0 flex-1 flex-col">
            {pageHeader()}
            {patientBlock}

        {addendumReason ? (
        <section className="clinical-block mb-2 break-inside-avoid border border-black/60 bg-black/[0.03] px-1 py-1">
          <SectionTitle>Adendo — correção</SectionTitle>
          <CellText text={addendumReason} lines={2} />
        </section>
        ) : null}

        {show("anamnesis") ? (
        <section className="clinical-block mb-2 break-inside-avoid">
          <SectionTitle>Anamnese</SectionTitle>
          <div className="mb-1 grid grid-cols-12 gap-x-1 gap-y-0.5 border border-black/80 px-1 py-0.5">
            <p className="clinical-text col-span-4 text-[9px] leading-tight">
              <span className="font-semibold">Último exame: </span>
              {formatLastExamRecency(data.anamnesis.lastExamDate) || "—"}
            </p>
            <div className="col-span-8">
              <p className="clinical-label mb-0.5 text-[8px] font-semibold leading-none">
                Lentes em uso
              </p>
              <LensesInUsePrint selected={data.anamnesis.lensesInUse} />
            </div>
          </div>
          <div className="min-w-0 space-y-0.5">
            <div>
              <p className="clinical-label text-[8px] font-semibold">Queixa principal</p>
              <CellText text={data.anamnesis.chiefComplaint} lines={2} />
            </div>
            <div>
              <p className="clinical-label text-[8px] font-semibold">Leisometria</p>
              <CellText text={data.anamnesis.leisometria} lines={2} />
            </div>
            <div>
              <p className="clinical-label text-[8px] font-semibold">Hist. ocular</p>
              <CellText text={data.anamnesis.ocularHistory} lines={2} />
            </div>
            <div>
              <p className="clinical-label text-[8px] font-semibold">História geral</p>
              <CellText text={data.anamnesis.generalHistory} lines={2} />
            </div>
          </div>
        </section>
        ) : null}

        {show("visualAcuity") ? (
        <section className="clinical-block mb-2 break-inside-avoid">
          <SectionTitle>Acuidade visual</SectionTitle>
          {data.visualAcuity.optotype ? (
            <p className="clinical-hint mb-0.5 text-center text-[7px] font-medium text-black/70">
              Optotipo: {formatVisualAcuityOptotype(data.visualAcuity.optotype)}
            </p>
          ) : null}
          <div className="grid grid-cols-2 gap-1">
            <VisualAcuityTable
              title="AV longe"
              pair={data.visualAcuity.far}
              notation={normalizeVisualAcuityNotation(
                data.visualAcuity.farNotation,
              )}
            />
            <VisualAcuityTable
              title="AV perto"
              variant="near"
              pair={data.visualAcuity.near}
              notation={normalizeVisualAcuityNotation(
                data.visualAcuity.nearNotation,
              )}
            />
          </div>
          <p className="clinical-hint mt-0.5 text-center text-[7px] text-black/55">
            SC sem correção · CC com correção · PH (longe)
            {normalizeVisualAcuityNotation(data.visualAcuity.farNotation) ===
              "jaeger" ||
            normalizeVisualAcuityNotation(data.visualAcuity.nearNotation) ===
              "jaeger"
              ? " · longe/perto em Jaeger (J) quando selecionado"
              : ""}
          </p>
        </section>
        ) : null}

        {show("dnpDp") ? (
          <ClinicalRecordDnpDpPrint dnpDp={dnpDp} />
        ) : null}

        {show("retinoscopy") ? (
        <section className="clinical-block mb-2 break-inside-avoid">
          <SectionTitle>Retinoscopia / Autorefrator</SectionTitle>
          <p className="clinical-subtitle mb-0.5 text-[7px] font-semibold uppercase text-black/70">
            Refração objetiva
          </p>
          <div className="mb-1 grid grid-cols-2 gap-1">
            <RefractionTable title="Longe" table={data.retinoscopy.far} />
            <ClinicalRecordAddPrintTable nearAdd={data.retinoscopy.nearAdd} />
          </div>
          <ClinicalRecordRefractionAcuityPairPrint
            acuity={data.retinoscopy.acuity}
          />
        </section>
        ) : null}

        {show("refraction") ? (
        <section className="clinical-block mb-2 break-inside-avoid">
          <SectionTitle>Afinamento</SectionTitle>
          <p className="clinical-subtitle mb-0.5 text-[7px] font-semibold uppercase text-black/70">
            Refração subjetiva
          </p>
          <div className="mb-1 grid grid-cols-2 gap-1">
            <RefractionTable title="Longe" table={data.refraction.far} />
            <ClinicalRecordAddPrintTable nearAdd={data.refraction.nearAdd} />
          </div>
          <ClinicalRecordRefractionAcuityPairPrint
            acuity={data.refraction.acuity}
          />
        </section>
        ) : null}

        {show("ophthalmicExam") ? (
          <section className="clinical-block mb-2 break-inside-avoid">
            <OphthalmicExamPrintPage
              exam={ophthalmicExam}
              iop={
                show("iop")
                  ? {
                      iopOd: data.exam.iopOd,
                      iopOe: data.exam.iopOe,
                      other: data.exam.other,
                    }
                  : undefined
              }
            />
          </section>
        ) : show("iop") ? (
          <section className="clinical-block mb-2 break-inside-avoid">
            <div className="oph-exam-print-block text-black">
              <ClinicalRecordIopPrint
                iopOd={data.exam.iopOd}
                iopOe={data.exam.iopOe}
                other={data.exam.other}
              />
            </div>
          </section>
        ) : null}

        {show("diagnosis") ? (
        <section className="clinical-block mb-2 break-inside-avoid">
          <SectionTitle>Observação</SectionTitle>
          <CellText text={data.conclusion.diagnosis} lines={6} />
        </section>
        ) : null}

        {show("finalRx") ? (
        <section className="clinical-block mb-2 break-inside-avoid border-2 border-black px-1 py-1">
          <SectionTitle>RX final</SectionTitle>
          <div className="grid grid-cols-2 gap-1">
            <RefractionTable
              title="Longe"
              table={data.finalRx.far}
              dnpMode={
                !dnpDp.showOnPrescription
                  ? "hide"
                  : dnpDp.toMeasure
                    ? "to_measure"
                    : "show"
              }
              dnpOd={dnpDp.od}
              dnpOe={dnpDp.oe}
            />
            {resolveEffectiveNearMode(data.finalRx) === "add" ? (
              <ClinicalRecordAddPrintTable nearAdd={data.finalRx.nearAdd} />
            ) : (
              <RefractionTable
                title="Perto"
                table={data.finalRx.near}
                dnpMode={
                  !dnpDp.showOnPrescription
                    ? "hide"
                    : dnpDp.toMeasure
                      ? "to_measure"
                      : "show"
                }
                dnpOd={dnpDp.nearOd}
                dnpOe={dnpDp.nearOe}
              />
            )}
          </div>
          <div className="mt-1">
            <ClinicalRecordRefractionAcuityPairPrint
              acuity={data.finalRx.acuity}
            />
          </div>
          {data.finalRx.observation.trim() ? (
            <div className="mt-1">
              <p className="clinical-subtitle mb-0.5 text-[7px] font-semibold uppercase text-black/70">
                Observação
              </p>
              <CellText text={data.finalRx.observation} lines={2} />
            </div>
          ) : null}
        </section>
        ) : null}

        {show("conduct") ? (
        <section className="clinical-block mb-2 break-inside-avoid">
          <SectionTitle>Conduta</SectionTitle>
          <CellText text={data.conclusion.conduct} lines={4} />
        </section>
        ) : null}

            <ClinicalRecordSignatureFooter
              professionalName={signature.name}
              registration={signature.registration}
            />
            </div>
          </ClinicalRecordPreviewPage>
        </div>
        </DocumentPaperFrame>
  );
}
