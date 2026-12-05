"use client";

import DocumentExportActions from "@/components/clinical-documents/DocumentExportActions";
import { CLINICAL_PAPER_FORMAT_ICON } from "@/components/clinical-documents/clinical-record/clinical-record-section-icons";
import { ToggleableSection } from "@/components/clinical-documents/clinical-record/ToggleableSection";
import { OccupationField } from "@/components/clinical-documents/OccupationField";
import { formatPhoneMask } from "@/lib/clinical-documents/format/prescription-format";
import { PSICANALISE_SECTION_LABELS } from "@/lib/clinical-documents/psicanalise-section-labels";
import {
  PATIENT_SEX_OPTIONS,
  REFERRAL_SOURCE_OPTIONS,
  RISK_MARKER_OPTIONS,
  WORK_STATUS_OPTIONS,
} from "@/lib/clinical-documents/psicanalise-record-options";
import type { PaperSize } from "@/lib/clinical-documents/types/prescription";
import {
  normalizePsicanaliseRecordSections,
  type PsicanaliseRecordPayload,
  type PsicanaliseRecordSectionId,
} from "@/lib/clinical-documents/types/psicanalise-record";
import { ClinicalDraftTextarea } from "@/components/clinical-documents/clinical-record/ClinicalDraftText";
import { useRef, type ReactNode } from "react";

type PsicanaliseRecordFormProps = {
  value: PsicanaliseRecordPayload;
  onChange: (next: PsicanaliseRecordPayload) => void;
  onPrint?: () => void | Promise<void>;
  onExportPdf?: () => void | Promise<void>;
  isExportingPdf?: boolean;
  isPrinting?: boolean;
  exportPdfError?: string | null;
  sectionsLocked?: boolean;
  readOnly?: boolean;
  hideExportActions?: boolean;
  /** Oculta a seção "Formato do papel" (ex.: formato no header). */
  hidePaperFormat?: boolean;
  onPreview?: () => void;
  onModuleSave?: () => void;
  isSaving?: boolean;
};

const inputClass =
  "w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2.5 text-sm text-on-surface outline-none focus:border-primary focus:ring-1 focus:ring-primary/40";

const textareaClass =
  "min-h-[72px] w-full resize-y rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2.5 text-sm leading-relaxed text-on-surface outline-none focus:border-primary focus:ring-1 focus:ring-primary/40";

function Field({
  label,
  children,
  asLabel = true,
}: {
  label: string;
  children: ReactNode;
  asLabel?: boolean;
}) {
  const className = "block space-y-1";
  const title = (
    <span className="text-xs font-medium text-on-surface-variant">{label}</span>
  );
  if (!asLabel) {
    return (
      <div className={className}>
        {title}
        {children}
      </div>
    );
  }
  return (
    <label className={className}>
      {title}
      {children}
    </label>
  );
}

export default function PsicanaliseRecordForm({
  value,
  onChange,
  onPrint,
  onExportPdf,
  isExportingPdf = false,
  isPrinting = false,
  exportPdfError = null,
  sectionsLocked = false,
  readOnly = false,
  hideExportActions = false,
  hidePaperFormat = false,
  onPreview,
  onModuleSave,
  isSaving = false,
}: PsicanaliseRecordFormProps) {
  const disabled = readOnly;
  const valueRef = useRef(value);
  valueRef.current = value;
  const emit = (next: PsicanaliseRecordPayload) => {
    valueRef.current = next;
    onChange(next);
  };
  const sections = normalizePsicanaliseRecordSections(value.sections);

  const setSectionEnabled = (id: PsicanaliseRecordSectionId, enabled: boolean) => {
    onChange({
      ...value,
      sections: { ...sections, [id]: enabled },
    });
  };

  const section = (id: PsicanaliseRecordSectionId) => sections[id];

  const moduleSaveProps = onModuleSave
    ? { onSave: onModuleSave, isSaving, saveDisabled: false }
    : {};

  const updatePatient = (
    field: keyof PsicanaliseRecordPayload["patient"],
    fieldValue: string,
  ) => {
    onChange({
      ...value,
      patient: { ...value.patient, [field]: fieldValue },
    });
  };

  const setPaperSize = (paperSize: PaperSize) => {
    onChange({ ...value, paperSize });
  };

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto pb-6 print:hidden">
      <ToggleableSection
        title={PSICANALISE_SECTION_LABELS.patientIdentification}
        enabled={section("patientIdentification")}
        onEnabledChange={(enabled) => setSectionEnabled("patientIdentification", enabled)}
        locked={sectionsLocked}
        {...moduleSaveProps}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="Nome completo">
              <input
                type="text"
                value={value.patient.fullName}
                disabled={disabled}
                onChange={(e) => updatePatient("fullName", e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
          <Field label="Telefone">
            <input
              type="tel"
              value={value.patient.phone}
              disabled={disabled}
              onChange={(e) => updatePatient("phone", formatPhoneMask(e.target.value))}
              className={inputClass}
            />
          </Field>
          <Field label="Data de nascimento">
            <input
              type="date"
              value={value.patient.birthDate}
              disabled={disabled}
              onChange={(e) => updatePatient("birthDate", e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Profissão" asLabel={false}>
            <OccupationField
              value={value.patient.occupation}
              disabled={disabled}
              onChange={(occupation) => updatePatient("occupation", occupation)}
            />
          </Field>
          <Field label="Sexo">
            <select
              value={value.patient.sex}
              disabled={disabled}
              onChange={(e) => updatePatient("sex", e.target.value)}
              className={inputClass}
            >
              <option value="">Selecione</option>
              {PATIENT_SEX_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Endereço">
              <input
                type="text"
                value={value.patient.address}
                disabled={disabled}
                onChange={(e) => updatePatient("address", e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
          <Field label="Primeiro atendimento">
            <input
              type="date"
              value={value.firstAppointmentDate}
              disabled={disabled}
              onChange={(e) => onChange({ ...value, firstAppointmentDate: e.target.value })}
              className={inputClass}
            />
          </Field>
        </div>
      </ToggleableSection>

      <ToggleableSection
        title={PSICANALISE_SECTION_LABELS.referralAndComplaint}
        enabled={section("referralAndComplaint")}
        onEnabledChange={(enabled) => setSectionEnabled("referralAndComplaint", enabled)}
        locked={sectionsLocked}
        {...moduleSaveProps}
      >
        <div className="space-y-3">
          <Field label="Como chegou ao consultório">
            <select
              value={value.referral.source}
              disabled={disabled}
              onChange={(e) =>
                onChange({
                  ...value,
                  referral: {
                    ...value.referral,
                    source: e.target.value as PsicanaliseRecordPayload["referral"]["source"],
                  },
                })
              }
              className={inputClass}
            >
              <option value="">Selecione</option>
              {REFERRAL_SOURCE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Motivo do encaminhamento">
            <ClinicalDraftTextarea
              rows={2}
              value={value.referral.reason}
              disabled={disabled}
              onChangeValue={(reason) =>
                emit({
                  ...valueRef.current,
                  referral: { ...valueRef.current.referral, reason },
                })
              }
              className={textareaClass}
            />
          </Field>
          <Field label="Queixa principal / demanda">
            <ClinicalDraftTextarea
              rows={3}
              value={value.chiefComplaint}
              disabled={disabled}
              onChangeValue={(chiefComplaint) =>
                emit({ ...valueRef.current, chiefComplaint })
              }
              className={textareaClass}
            />
          </Field>
        </div>
      </ToggleableSection>

      <ToggleableSection
        title={PSICANALISE_SECTION_LABELS.clinicalHistory}
        enabled={section("clinicalHistory")}
        onEnabledChange={(enabled) => setSectionEnabled("clinicalHistory", enabled)}
        locked={sectionsLocked}
        {...moduleSaveProps}
      >
        <div className="space-y-3">
          <Field label="Histórico familiar">
            <ClinicalDraftTextarea
              rows={3}
              value={value.familyHistory}
              disabled={disabled}
              onChangeValue={(familyHistory) =>
                emit({ ...valueRef.current, familyHistory })
              }
              className={textareaClass}
            />
          </Field>
          <Field label="Tratamentos anteriores — tempo">
            <input
              type="text"
              value={value.previousTreatment.duration}
              disabled={disabled}
              onChange={(e) =>
                onChange({
                  ...value,
                  previousTreatment: {
                    ...value.previousTreatment,
                    duration: e.target.value,
                  },
                })
              }
              className={inputClass}
            />
          </Field>
          <Field label="Motivo da interrupção">
            <ClinicalDraftTextarea
              rows={2}
              value={value.previousTreatment.interruptionReason}
              disabled={disabled}
              onChangeValue={(interruptionReason) =>
                emit({
                  ...valueRef.current,
                  previousTreatment: {
                    ...valueRef.current.previousTreatment,
                    interruptionReason,
                  },
                })
              }
              className={textareaClass}
            />
          </Field>
        </div>
      </ToggleableSection>

      <ToggleableSection
        title={PSICANALISE_SECTION_LABELS.riskMarkers}
        enabled={section("riskMarkers")}
        onEnabledChange={(enabled) => setSectionEnabled("riskMarkers", enabled)}
        locked={sectionsLocked}
        {...moduleSaveProps}
      >
        <div className="space-y-1">
          {RISK_MARKER_OPTIONS.map((option) => (
            <label
              key={option.value}
              className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-1 text-sm text-on-surface"
            >
              <input
                type="checkbox"
                checked={value.riskMarkers[option.value]}
                disabled={disabled}
                onChange={(event) =>
                  onChange({
                    ...value,
                    riskMarkers: {
                      ...value.riskMarkers,
                      [option.value]: event.target.checked,
                    },
                  })
                }
                className="h-4 w-4 cursor-pointer rounded border-outline-variant text-primary"
              />
              {option.label}
            </label>
          ))}
        </div>
      </ToggleableSection>

      <ToggleableSection
        title={PSICANALISE_SECTION_LABELS.lifeAndAgreement}
        enabled={section("lifeAndAgreement")}
        onEnabledChange={(enabled) => setSectionEnabled("lifeAndAgreement", enabled)}
        locked={sectionsLocked}
        {...moduleSaveProps}
      >
        <div className="space-y-3">
          <Field label="Infância e adolescência">
            <ClinicalDraftTextarea
              rows={3}
              value={value.lifeHistory.childhoodAndAdolescence}
              disabled={disabled}
              onChangeValue={(childhoodAndAdolescence) =>
                emit({
                  ...valueRef.current,
                  lifeHistory: {
                    ...valueRef.current.lifeHistory,
                    childhoodAndAdolescence,
                  },
                })
              }
              className={textareaClass}
            />
          </Field>
          <Field label="Vida afetiva e sexualidade">
            <ClinicalDraftTextarea
              rows={3}
              value={value.lifeHistory.affectiveLifeAndSexuality}
              disabled={disabled}
              onChangeValue={(affectiveLifeAndSexuality) =>
                emit({
                  ...valueRef.current,
                  lifeHistory: {
                    ...valueRef.current.lifeHistory,
                    affectiveLifeAndSexuality,
                  },
                })
              }
              className={textareaClass}
            />
          </Field>
          <Field label="Frequência das sessões">
            <input
              type="text"
              value={value.therapeuticAgreement.frequency}
              disabled={disabled}
              onChange={(e) =>
                onChange({
                  ...value,
                  therapeuticAgreement: {
                    ...value.therapeuticAgreement,
                    frequency: e.target.value,
                  },
                })
              }
              className={inputClass}
            />
          </Field>
          <Field label="Horário">
            <input
              type="text"
              value={value.therapeuticAgreement.schedule}
              disabled={disabled}
              onChange={(e) =>
                onChange({
                  ...value,
                  therapeuticAgreement: {
                    ...value.therapeuticAgreement,
                    schedule: e.target.value,
                  },
                })
              }
              className={inputClass}
            />
          </Field>
          <Field label="Situação de trabalho">
            <select
              value={value.work.status}
              disabled={disabled}
              onChange={(e) =>
                onChange({
                  ...value,
                  work: {
                    ...value.work,
                    status: e.target.value as PsicanaliseRecordPayload["work"]["status"],
                  },
                })
              }
              className={inputClass}
            >
              <option value="">Selecione</option>
              {WORK_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Impressões do primeiro encontro">
            <ClinicalDraftTextarea
              rows={3}
              value={value.clinicalImpressions.transferenceAndCountertransference}
              disabled={disabled}
              onChangeValue={(transferenceAndCountertransference) =>
                emit({
                  ...valueRef.current,
                  clinicalImpressions: {
                    ...valueRef.current.clinicalImpressions,
                    transferenceAndCountertransference,
                  },
                })
              }
              className={textareaClass}
            />
          </Field>
        </div>
      </ToggleableSection>

      {hidePaperFormat ? null : (
        <ToggleableSection
          title="Formato do papel"
          icon={CLINICAL_PAPER_FORMAT_ICON}
          enabled
          onEnabledChange={() => {}}
          locked
          {...moduleSaveProps}
        >
          <div className="flex gap-3">
            {(
              [
                { id: "a4" as const, label: "A4" },
                { id: "a5" as const, label: "A5" },
              ] as const
            ).map((option) => (
              <label
                key={option.id}
                className={`flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors ${
                  value.paperSize === option.id
                    ? "border-on-surface bg-on-surface text-surface"
                    : "border-outline-variant bg-surface-container-lowest text-on-surface hover:border-outline"
                }`}
              >
                <input
                  type="radio"
                  name="psicanalisePaperSize"
                  value={option.id}
                  checked={value.paperSize === option.id}
                  disabled={disabled}
                  onChange={() => setPaperSize(option.id)}
                  className="sr-only"
                />
                {option.label}
              </label>
            ))}
          </div>
        </ToggleableSection>
      )}

      {!hideExportActions ? (
        <DocumentExportActions
          onPrint={onPrint}
          onExportPdf={onExportPdf}
          isExporting={isExportingPdf}
          isPrinting={isPrinting}
          exportError={exportPdfError}
          onPreview={onPreview}
          paperSize={value.paperSize}
        />
      ) : null}
    </div>
  );
}
