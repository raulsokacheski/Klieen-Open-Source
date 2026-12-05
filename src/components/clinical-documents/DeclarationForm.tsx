"use client";

import { ClearFieldsButton } from "@/components/clinical-documents/ClearFieldsButton";
import { ClinicalDateField } from "@/components/clinical-documents/ClinicalDateField";
import { ClinicalFichaExportChrome } from "@/components/clinical-documents/ClinicalFichaExportHeaderSlot";
import { RotateCcw } from "lucide-react";
import {
  createDefaultDeclarationTexts,
  createDefaultOpticalResponsibilityTexts,
} from "@/lib/clinical-documents/defaults/declaration-defaults";
import type { PaperSize } from "@/lib/clinical-documents/types/prescription";
import {
  isOpticalResponsibilityDeclaration,
  type DeclarationPayload,
} from "@/lib/clinical-documents/types/declaration";

type DeclarationFormProps = {
  value: DeclarationPayload;
  onChange: (next: DeclarationPayload) => void;
  onPrint: (paperSize?: PaperSize) => void | Promise<void>;
  onExportPdf: (paperSize?: PaperSize) => void | Promise<void>;
  isExportingPdf?: boolean;
  isPrinting?: boolean;
  exportPdfError?: string | null;
  hideAttendance?: boolean;
  primarySectionLabel?: string;
  secondarySectionLabel?: string;
  exportDisabled?: boolean;
  /** Oculta Baixar/Imprimir (export só no preview do documento salvo). */
  hideExportActions?: boolean;
};

const inputClass =
  "w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface outline-none focus:border-primary focus:ring-1 focus:ring-primary/40";

const textareaClass =
  "min-h-[120px] w-full resize-y rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm leading-relaxed text-on-surface outline-none focus:border-primary focus:ring-1 focus:ring-primary/40";

function Section({
  title,
  children,
  onClear,
}: {
  title: string;
  children: React.ReactNode;
  onClear?: () => void;
}) {
  return (
    <section className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-on-surface-variant">
          {title}
        </h2>
        {onClear ? (
          <ClearFieldsButton
            onClear={onClear}
            aria-label={`Limpar seção ${title}`}
          />
        ) : null}
      </div>
      {children}
    </section>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-on-surface-variant">{label}</span>
      {children}
    </label>
  );
}

export default function DeclarationForm({
  value,
  onChange,
  onPrint,
  onExportPdf,
  isExportingPdf = false,
  isPrinting = false,
  exportPdfError = null,
  hideAttendance = false,
  primarySectionLabel = "Declaração",
  secondarySectionLabel = "Comparecimento",
  exportDisabled = false,
  hideExportActions = false,
}: DeclarationFormProps) {
  const isTermo = isOpticalResponsibilityDeclaration(value);
  const hideAttendanceSection = hideAttendance || isTermo;
  const bodyLabel = isTermo ? "Texto do termo" : primarySectionLabel;

  const resetTexts = () => {
    const defaults = isTermo
      ? createDefaultOpticalResponsibilityTexts()
      : createDefaultDeclarationTexts();
    onChange({
      ...value,
      title: defaults.title,
      declarationText: defaults.declarationText,
      attendanceText: isTermo ? "" : defaults.attendanceText,
      variant: isTermo ? "optical_responsibility" : value.variant ?? "attendance",
    });
  };

  const setPaperSize = (paperSize: PaperSize) => {
    onChange({ ...value, paperSize });
  };

  return (
    <div className="flex flex-col gap-4 pb-2 print:hidden">
      {!hideExportActions ? (
        <ClinicalFichaExportChrome
          paperSize={value.paperSize === "a5" ? "a5" : "a4"}
          onPaperSizeChange={setPaperSize}
          onDownloadPdf={(size) => {
            setPaperSize(size);
            return onExportPdf(size);
          }}
          onPrint={(size) => {
            setPaperSize(size);
            return onPrint(size);
          }}
          isExporting={isExportingPdf}
          isPrinting={isPrinting}
          exportError={exportPdfError}
          disabled={exportDisabled}
        />
      ) : null}
      <Section
        title="Paciente, local e data"
        onClear={() =>
          onChange({
            ...value,
            patient: { fullName: "" },
            footer: {
              city: "",
              date: new Date().toISOString().slice(0, 10),
            },
            solicitanteDocument: isTermo ? "" : value.solicitanteDocument,
          })
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="Nome do paciente">
              <input
                type="text"
                value={value.patient.fullName}
                onChange={(e) =>
                  onChange({
                    ...value,
                    patient: { fullName: e.target.value },
                  })
                }
                placeholder="Maria Silva"
                className={inputClass}
              />
            </Field>
          </div>
          <Field label="Cidade">
            <input
              type="text"
              value={value.footer.city}
              onChange={(e) =>
                onChange({
                  ...value,
                  footer: { ...value.footer, city: e.target.value },
                })
              }
              placeholder="Curitiba"
              className={inputClass}
            />
          </Field>
          <Field label="Data">
            <ClinicalDateField
              value={value.footer.date}
              onChange={(date) =>
                onChange({
                  ...value,
                  footer: { ...value.footer, date },
                })
              }
              dialogTitle="Data"
              yearSpan={40}
              disallowFuture
            />
          </Field>
          {isTermo ? (
            <div className="sm:col-span-2">
              <Field label="RG/CPF do(a) solicitante">
                <input
                  type="text"
                  value={value.solicitanteDocument ?? ""}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      solicitanteDocument: e.target.value,
                    })
                  }
                  placeholder="000.000.000-00"
                  className={inputClass}
                />
              </Field>
            </div>
          ) : null}
        </div>
      </Section>

      <Section
        title={isTermo ? "Texto do termo" : "Texto da declaração"}
        onClear={resetTexts}
      >
        <div className="space-y-3">
          <Field label="Título do documento">
            <input
              type="text"
              value={value.title}
              onChange={(e) => onChange({ ...value, title: e.target.value })}
              placeholder={
                isTermo
                  ? "DECLARAÇÃO DE PRESCRIÇÃO ÓPTICA SOB RESPONSABILIDADE"
                  : "DECLARAÇÃO E COMPARECIMENTO"
              }
              className={`${inputClass} uppercase`}
            />
          </Field>
          <Field label={bodyLabel}>
            <textarea
              value={value.declarationText}
              onChange={(e) =>
                onChange({ ...value, declarationText: e.target.value })
              }
              className={textareaClass}
              rows={isTermo ? 8 : 6}
            />
          </Field>
          {!hideAttendanceSection ? (
            <Field label={secondarySectionLabel}>
              <textarea
                value={value.attendanceText}
                onChange={(e) =>
                  onChange({ ...value, attendanceText: e.target.value })
                }
                className={textareaClass}
                rows={5}
              />
            </Field>
          ) : null}
          <button
            type="button"
            onClick={resetTexts}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs font-medium text-on-surface transition-colors hover:bg-surface-container-low"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restaurar textos padrão
          </button>
        </div>
      </Section>
    </div>
  );
}
