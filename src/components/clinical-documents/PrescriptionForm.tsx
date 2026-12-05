"use client";

import { useMemo } from "react";
import { ClearFieldsButton } from "@/components/clinical-documents/ClearFieldsButton";
import { ClinicalDateField } from "@/components/clinical-documents/ClinicalDateField";
import { ClinicalFichaExportChrome } from "@/components/clinical-documents/ClinicalFichaExportHeaderSlot";
import { GlassesOnlyForNearToggle } from "@/components/clinical-documents/GlassesOnlyForNearToggle";
import { NearAddFields } from "@/components/clinical-documents/NearAddFields";
import { PrescriptionTableFields } from "@/components/clinical-documents/PrescriptionTableFields";
import {
  resolveGlassesOnlyForNear,
  resolveNearAdd,
  resolveNearMode,
  resolveEffectiveNearMode,
  syncNearCylinderAxisFromFar,
} from "@/lib/clinical-documents/format/prescription-near";
import type { PaperSize, PrescriptionPayload } from "@/lib/clinical-documents/types/prescription";
import {
  emptyNearAdd,
  emptyPrescriptionTable,
} from "@/lib/clinical-documents/types/prescription";
import {
  formatCylinderAxisValidationSummary,
  validatePrescriptionCylinderAxis,
} from "@/lib/clinical-documents/validate/validate-cylinder-axis";
import { AlertCircle, ClipboardList } from "lucide-react";

type PrescriptionFormProps = {
  value: PrescriptionPayload;
  onChange: (next: PrescriptionPayload) => void;
  onPrint: (paperSize?: PaperSize) => void | Promise<void>;
  onExportPdf: (paperSize?: PaperSize) => void | Promise<void>;
  isExportingPdf?: boolean;
  isPrinting?: boolean;
  exportPdfError?: string | null;
  /** Receita vinculada à ficha: grau e observação só espelham a ficha; cidade/data editáveis. */
  rxFieldsLocked?: boolean;
  /** Receita avulsa (sem sourceFichaId): aviso de ausência de vínculo. */
  unlinkedFromClinicalRecord?: boolean;
  /** Bloqueia Baixar/Imprimir (ex.: validação de eixo). */
  exportDisabled?: boolean;
  /** Oculta Baixar/Imprimir (ex.: edição no workspace — export só no preview salvo). */
  hideExportActions?: boolean;
};

const inputClass =
  "w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface outline-none focus:border-primary focus:ring-1 focus:ring-primary/40";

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

function PrescriptionTableForm({
  title,
  table,
  onTableChange,
  fieldsLocked,
  onClear,
}: {
  title: string;
  table: PrescriptionPayload["far"];
  onTableChange: (next: PrescriptionPayload["far"]) => void;
  fieldsLocked?: boolean;
  onClear?: () => void;
}) {
  return (
    <Section title={title} onClear={fieldsLocked ? undefined : onClear}>
      <PrescriptionTableFields
        table={table}
        onTableChange={onTableChange}
        fieldsLocked={fieldsLocked}
      />
    </Section>
  );
}

export default function PrescriptionForm({
  value,
  onChange,
  onPrint,
  onExportPdf,
  isExportingPdf = false,
  isPrinting = false,
  exportPdfError = null,
  rxFieldsLocked = false,
  unlinkedFromClinicalRecord = false,
  exportDisabled = false,
  hideExportActions = false,
}: PrescriptionFormProps) {
  const updatePatient = (fullName: string) => {
    onChange({ ...value, patient: { fullName } });
  };

  const updateFooter = (
    field: keyof PrescriptionPayload["footer"],
    fieldValue: string,
  ) => {
    onChange({
      ...value,
      footer: { ...value.footer, [field]: fieldValue },
    });
  };

  const setPaperSize = (paperSize: PaperSize) => {
    onChange({ ...value, paperSize });
  };

  const nearMode = resolveEffectiveNearMode(value);
  const glassesOnlyForNear = resolveGlassesOnlyForNear(value);
  const nearAdd = resolveNearAdd(
    value as PrescriptionPayload & { nearDd?: PrescriptionPayload["nearAdd"] },
  );

  const cylinderAxisError = useMemo(() => {
    const contexts = validatePrescriptionCylinderAxis(value);
    if (!contexts.length) return null;
    return formatCylinderAxisValidationSummary(contexts);
  }, [value]);

  return (
    <div className="flex flex-col gap-4 pb-2 print:hidden">
      {!hideExportActions ? (
        <ClinicalFichaExportChrome
          paperSize={value.paperSize === "a5" ? "a5" : "a4"}
          onPaperSizeChange={setPaperSize}
          onDownloadPdf={(size) => {
            if (cylinderAxisError) return;
            setPaperSize(size);
            return onExportPdf(size);
          }}
          onPrint={(size) => {
            if (cylinderAxisError) return;
            setPaperSize(size);
            return onPrint(size);
          }}
          isExporting={isExportingPdf}
          isPrinting={isPrinting}
          exportError={exportPdfError}
          disabled={Boolean(cylinderAxisError) || exportDisabled}
        />
      ) : null}
      {unlinkedFromClinicalRecord && !rxFieldsLocked ? (
        <div
          className="flex items-start gap-3 rounded-2xl border border-outline-variant/50 bg-surface-container-low/80 px-4 py-3.5"
          role="status"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-on-surface/8 text-on-surface-variant">
            <AlertCircle className="h-4 w-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-on-surface">
              Essa receita não tem vínculo com ficha clínica
            </p>
            <p className="mt-0.5 text-xs leading-snug text-on-surface-variant">
              Receita avulsa — os dados são preenchidos manualmente aqui.
            </p>
          </div>
        </div>
      ) : null}
      {rxFieldsLocked ? (
        <div
          className="flex items-start gap-3 rounded-2xl border border-primary/25 bg-primary/8 px-4 py-3.5"
          role="status"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <ClipboardList className="h-4 w-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-on-surface">
              Dados vindos da ficha clínica
            </p>
            <p className="mt-0.5 text-xs leading-snug text-on-surface-variant">
              Paciente, grau e observação vêm da ficha clínica. Aqui você
              pode editar cidade e data.
            </p>
          </div>
        </div>
      ) : null}

      {!rxFieldsLocked ? (
        <Section
          title="Paciente"
          onClear={() => onChange({ ...value, patient: { fullName: "" } })}
        >
          <Field label="Nome completo">
            <input
              type="text"
              value={value.patient.fullName}
              onChange={(e) => updatePatient(e.target.value)}
              className={inputClass}
            />
          </Field>
        </Section>
      ) : null}

      {!rxFieldsLocked ? (
        <>
          <PrescriptionTableForm
            title="Para Longe"
            table={value.far}
            fieldsLocked={false}
            onClear={() => {
              const far = emptyPrescriptionTable(value.far);
              const next: PrescriptionPayload = { ...value, far };
              if (resolveNearMode(value.nearMode) === "table") {
                next.near = syncNearCylinderAxisFromFar(value.near, far);
              }
              onChange(next);
            }}
            onTableChange={(far) => {
              const next: PrescriptionPayload = { ...value, far };
              if (resolveNearMode(value.nearMode) === "table") {
                next.near = syncNearCylinderAxisFromFar(value.near, far);
              }
              onChange(next);
            }}
          />

          <Section
            title="Para Perto"
            onClear={() =>
              onChange({
                ...value,
                glassesOnlyForNear: false,
                nearMode: "add",
                near: emptyPrescriptionTable(value.near),
                nearAdd: emptyNearAdd(),
              })
            }
          >
            <GlassesOnlyForNearToggle
              className="mb-4"
              checked={glassesOnlyForNear}
              onCheckedChange={(checked) => {
                const next: PrescriptionPayload = {
                  ...value,
                  glassesOnlyForNear: checked,
                };
                if (checked && resolveNearMode(value.nearMode) === "add") {
                  next.nearMode = "table";
                  next.near = syncNearCylinderAxisFromFar(value.near, value.far);
                }
                if (!checked) {
                  next.nearMode = "add";
                }
                onChange(next);
              }}
            />
            <div
              className="mb-4 inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-outline-variant/50 bg-surface p-0.5"
              role="group"
              aria-label="Modo de grau para perto"
            >
              {(
                [
                  { id: "add" as const, label: "ADD (adição)" },
                  { id: "table" as const, label: "Grau (tabela)" },
                ] as const
              ).map((option) => {
                const addDisabled = option.id === "add" && glassesOnlyForNear;
                const selected = nearMode === option.id && !addDisabled;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    disabled={addDisabled}
                    title={
                      option.id === "add" && glassesOnlyForNear
                        ? "ADD indisponível em óculos somente para perto — use a tabela de grau"
                        : undefined
                    }
                    onClick={() => {
                      if (addDisabled) return;
                      if (option.id === "table") {
                        onChange({
                          ...value,
                          nearMode: "table",
                          near: syncNearCylinderAxisFromFar(
                            value.near,
                            value.far,
                          ),
                        });
                        return;
                      }
                      onChange({ ...value, nearMode: "add" });
                    }}
                    className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      addDisabled
                        ? "cursor-not-allowed text-outline opacity-50"
                        : selected
                          ? "cursor-pointer bg-on-surface text-surface"
                          : "cursor-pointer text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            {glassesOnlyForNear ? (
              <p className="mb-3 text-xs text-on-surface-variant">
                Em óculos somente para perto, preencha o grau completo na
                tabela — ADD fica indisponível.
              </p>
            ) : null}
            {nearMode === "table" || glassesOnlyForNear ? (
              <PrescriptionTableFields
                table={value.near}
                inheritCylinderAxisFrom={
                  glassesOnlyForNear ? undefined : value.far
                }
                onTableChange={(near) => {
                  onChange({
                    ...value,
                    near: glassesOnlyForNear
                      ? near
                      : syncNearCylinderAxisFromFar(near, value.far),
                  });
                }}
              />
            ) : (
              <NearAddFields
                value={nearAdd}
                onChange={(nextNearAdd) => {
                  onChange({
                    ...value,
                    nearMode: "add",
                    nearAdd: nextNearAdd,
                  });
                }}
              />
            )}
          </Section>
        </>
      ) : null}

      <Section
        title="Rodapé"
        onClear={() =>
          onChange({
            ...value,
            footer: {
              observation: rxFieldsLocked ? value.footer.observation : "",
              city: "",
              date: new Date().toISOString().slice(0, 10),
            },
          })
        }
      >
        <div className="grid gap-3">
          {rxFieldsLocked ? (
            <div>
              <p className="mb-1 text-xs font-medium text-on-surface-variant">
                Observação
              </p>
              {value.footer.observation.trim() ? (
                <p className="whitespace-pre-wrap rounded-lg border border-outline-variant/50 bg-surface-container-low px-3 py-2 text-sm text-on-surface">
                  {value.footer.observation}
                </p>
              ) : (
                <p className="rounded-lg border border-dashed border-outline-variant/50 px-3 py-2 text-sm text-on-surface-variant">
                  Preencha na RX final da ficha clínica.
                </p>
              )}
            </div>
          ) : (
            <Field label="Observação">
              <textarea
                value={value.footer.observation}
                onChange={(e) => updateFooter("observation", e.target.value)}
                rows={4}
                className={`${inputClass} resize-y`}
              />
            </Field>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Cidade">
              <input
                type="text"
                value={value.footer.city}
                onChange={(e) => updateFooter("city", e.target.value)}
                placeholder="Cidade"
                className={inputClass}
              />
            </Field>
            <Field label="Data">
              <ClinicalDateField
                value={value.footer.date}
                onChange={(date) => updateFooter("date", date)}
                dialogTitle="Data"
                yearSpan={40}
                disallowFuture
              />
            </Field>
          </div>
        </div>
      </Section>
    </div>
  );
}
