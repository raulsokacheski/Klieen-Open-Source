"use client";

import DocumentExportActions from "@/components/clinical-documents/DocumentExportActions";
import { LogoUrlField } from "@/components/clinical-documents/LogoUrlField";
import { PrescriptionTableFields } from "@/components/clinical-documents/PrescriptionTableFields";
import { FinalRxNearFields } from "@/components/clinical-documents/FinalRxNearFields";
import { NearPrescriptionFields } from "@/components/clinical-documents/NearPrescriptionFields";
import { RefractionAcuityPairFields } from "@/components/clinical-documents/RefractionAcuityPairFields";
import { VisualAcuityModuleFields } from "@/components/clinical-documents/VisualAcuityModuleFields";
import { DnpDpFields } from "@/components/clinical-documents/DnpDpFields";
import { OphthalmicExamFields } from "@/components/clinical-documents/OphthalmicExamFields";
import { DegreeFieldsSection } from "@/components/clinical-documents/DegreeFieldsSection";
import { ClinicalDateField } from "@/components/clinical-documents/ClinicalDateField";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  propagateDnpDpToRx,
  withRxFarTableUpdate,
} from "@/lib/clinical-documents/format/clinical-dnp-sync";
import { clearClinicalRecordModule } from "@/lib/clinical-documents/format/clear-clinical-record-module";
import {
  formatPhoneMask,
  normalizeUppercase,
} from "@/lib/clinical-documents/format/prescription-format";
import { ageFromBirthDate } from "@/lib/clinical-documents/format/clinical-record-format";
import { formatCPF } from "@/lib/validation/br-format";
import type { PaperSize } from "@/lib/clinical-documents/types/prescription";
import {
  emptyNearAdd,
  emptyPrescriptionTable,
} from "@/lib/clinical-documents/types/prescription";
import {
  normalizeClinicalRecordSections,
  type ClinicalRecordPayload,
  type ClinicalRecordSectionId,
} from "@/lib/clinical-documents/types/clinical-record";
import { ClinicalRecordIopFields } from "@/components/clinical-documents/clinical-record/ClinicalRecordIopFields";
import {
  CLINICAL_PAPER_FORMAT_ICON,
  CLINICAL_RECORD_SECTION_ICONS,
} from "@/components/clinical-documents/clinical-record/clinical-record-section-icons";
import {
  buildClinicalRecordNavItems,
  ClinicalRecordSectionNav,
  FICHA_SECTION_ANCHOR_PREFIX,
  fichaSectionAnchorId,
  type FichaFormViewMode,
  type FichaNavSectionId,
} from "@/components/clinical-documents/clinical-record/ClinicalRecordSectionNav";
import {
  ToggleableSection,
  SectionSaveFooter,
} from "@/components/clinical-documents/clinical-record/ToggleableSection";
import { MobileModulePager } from "@/components/clinical-documents/clinical-record/MobileModulePager";
import { AnamnesisFields } from "@/components/clinical-documents/AnamnesisFields";
import { OccupationField } from "@/components/clinical-documents/OccupationField";
import type { LucideIcon } from "lucide-react";
import {
  formatCylinderAxisValidationSummary,
  validateClinicalRecordCylinderAxis,
} from "@/lib/clinical-documents/validate/validate-cylinder-axis";
import { ClearFieldsButton } from "@/components/clinical-documents/ClearFieldsButton";
import { ClinicalDraftTextarea } from "@/components/clinical-documents/clinical-record/ClinicalDraftText";

type ClinicalRecordFormProps = {
  value: ClinicalRecordPayload;
  onChange: (next: ClinicalRecordPayload) => void;
  onPrint: () => void | Promise<void>;
  onExportPdf: () => void | Promise<void>;
  isExportingPdf?: boolean;
  isPrinting?: boolean;
  exportPdfError?: string | null;
  sectionsLocked?: boolean;
  /** Oculta cabeçalho e logo no formulário (dados vêm do cadastro). */
  hideCadastroSections?: boolean;
  /** Oculta botões de imprimir/exportar PDF (ex.: preview em Records). */
  hideExportActions?: boolean;
  /** Oculta a seção "Formato do papel" (ex.: formato no header). */
  hidePaperFormat?: boolean;
  /** Abre pré-visualização da ficha (pop-up no atendimento). */
  onPreview?: () => void;
  onModuleSave?: () => void;
  isSaving?: boolean;
  /** Somente leitura — desabilita campos, mas mantém o menu lateral clicável. */
  readOnly?: boolean;
};

const inputClass =
  "w-full rounded-md border-2 border-transparent bg-surface-container-low px-3 py-2 text-sm text-on-surface outline-none transition-colors focus:border-primary focus:bg-surface-container-lowest focus:ring-0";

const textareaBaseClass =
  "w-full resize-y rounded-md border-2 border-transparent bg-surface-container-low px-3 py-2 text-sm leading-relaxed text-on-surface outline-none transition-colors focus:border-primary focus:bg-surface-container-lowest focus:ring-0";
const textareaClass = `min-h-[72px] ${textareaBaseClass}`;

function SettingsSection({
  title,
  icon: Icon,
  children,
  onSave,
  isSaving = false,
  saveDisabled = false,
  onClear,
  id,
  mobilePager = null,
}: {
  title: string;
  icon?: LucideIcon;
  children: React.ReactNode;
  onSave?: () => void;
  isSaving?: boolean;
  saveDisabled?: boolean;
  onClear?: () => void;
  id?: string;
  mobilePager?: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className="relative scroll-mt-28 overflow-hidden rounded-2xl border border-surface-container-highest bg-surface-container-lowest shadow-sm lg:scroll-mt-24"
    >
      <div className="flex items-center justify-between gap-3 border-b border-surface-container-highest bg-surface-bright px-4 py-4 sm:px-8 sm:py-6">
        <div className="flex items-center gap-3">
          {Icon ? (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-outline-variant bg-surface-container-low text-primary">
              <Icon className="h-5 w-5" aria-hidden />
            </span>
          ) : null}
          <h2 className="text-base font-semibold uppercase tracking-wide text-on-surface">
            {title}
          </h2>
        </div>
        {onClear ? (
          <ClearFieldsButton
            onClear={onClear}
            label="Limpar módulo"
            aria-label={`Limpar módulo ${title}`}
          />
        ) : null}
      </div>
      <div className="px-4 py-4 sm:px-8 sm:py-8">{children}</div>
      {onSave ? (
        <SectionSaveFooter onSave={onSave} isSaving={isSaving} saveDisabled={saveDisabled} />
      ) : null}
      {mobilePager}
    </section>
  );
}

function Field({
  label,
  children,
  /** false quando o filho é botão/sheet (label + button no mobile quebra o toque). */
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

export default function ClinicalRecordForm({
  value,
  onChange,
  onPrint,
  onExportPdf,
  isExportingPdf = false,
  isPrinting = false,
  exportPdfError = null,
  sectionsLocked = false,
  hideCadastroSections = false,
  hideExportActions = false,
  hidePaperFormat = false,
  onPreview,
  onModuleSave,
  isSaving = false,
  readOnly = false,
}: ClinicalRecordFormProps) {
  const cylinderAxisError = useMemo(() => {
    const contexts = validateClinicalRecordCylinderAxis(value);
    if (!contexts.length) return null;
    return formatCylinderAxisValidationSummary(contexts);
  }, [value]);

  const patientAge = useMemo(
    () => ageFromBirthDate(value.patient.birthDate),
    [value.patient.birthDate],
  );

  const valueRef = useRef(value);
  valueRef.current = value;

  const emit = (next: ClinicalRecordPayload) => {
    valueRef.current = next;
    onChange(next);
  };

  const handlePrint = () => {
    if (cylinderAxisError) return;
    void onPrint();
  };

  const handleExportPdf = () => {
    if (cylinderAxisError) return;
    void onExportPdf();
  };

  const updateHeader = (
    field: keyof ClinicalRecordPayload["header"],
    fieldValue: string,
  ) => {
    emit({
      ...valueRef.current,
      header: { ...valueRef.current.header, [field]: fieldValue },
    });
  };

  const setPaperSize = (paperSize: PaperSize) => {
    emit({ ...valueRef.current, paperSize });
  };

  const sections = normalizeClinicalRecordSections(value.sections);

  const setSectionEnabled = (
    id: ClinicalRecordSectionId,
    enabled: boolean,
  ) => {
    emit({
      ...valueRef.current,
      sections: { ...sections, [id]: enabled },
    });
  };

  const clearModule = (id: ClinicalRecordSectionId) => {
    emit(clearClinicalRecordModule(valueRef.current, id));
  };

  const section = (id: ClinicalRecordSectionId) => sections[id];

  const moduleSaveProps = onModuleSave
    ? {
        onSave: onModuleSave,
        isSaving,
        saveDisabled: Boolean(cylinderAxisError),
      }
    : {};

  const navItems = useMemo(
    () =>
      buildClinicalRecordNavItems({
        hideCadastroSections,
        hidePaperFormat,
        sections,
        sectionsLocked,
      }),
    [hideCadastroSections, hidePaperFormat, sections, sectionsLocked],
  );

  const [viewMode, setViewMode] = useState<FichaFormViewMode>("focus");
  const [activeSection, setActiveSection] = useState<FichaNavSectionId>(
    () => navItems[0]?.id ?? "patient",
  );
  /** Evita o scroll-spy sobrescrever o destino logo após Voltar/Avançar. */
  const programmaticScrollUntilRef = useRef(0);

  useEffect(() => {
    if (!navItems.some((item) => item.id === activeSection)) {
      setActiveSection(navItems[0]?.id ?? "patient");
    }
  }, [navItems, activeSection]);

  /** Modo módulo: uma seção por vez (mobile e desktop). Completa: âncoras. */
  const focusOneModule = viewMode === "focus";
  const showSection = (id: FichaNavSectionId) =>
    !focusOneModule || activeSection === id;

  const handleSelectSection = (id: FichaNavSectionId) => {
    setActiveSection(id);
    programmaticScrollUntilRef.current = Date.now() + 700;
    if (viewMode === "full") {
      requestAnimationFrame(() => {
        document
          .getElementById(fichaSectionAnchorId(id))
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    } else {
      requestAnimationFrame(() => {
        document
          .getElementById(fichaSectionAnchorId(id))
          ?.scrollIntoView({ behavior: "auto", block: "start" });
      });
    }
  };

  const sectionChrome = (id: FichaNavSectionId) => {
    const idx = navItems.findIndex((item) => item.id === id);
    if (idx < 0) return moduleSaveProps;
    const prev = idx > 0 ? navItems[idx - 1] : null;
    const next = idx < navItems.length - 1 ? navItems[idx + 1] : null;
    return {
      ...moduleSaveProps,
      mobilePager: (
        <MobileModulePager
          onPrev={prev ? () => handleSelectSection(prev.id) : undefined}
          onNext={next ? () => handleSelectSection(next.id) : undefined}
          prevLabel={prev?.label}
          nextLabel={next?.label}
        />
      ),
    };
  };

  /** No modo completa (mobile), destaca no topo a seção visível. */
  useEffect(() => {
    if (viewMode !== "full" || typeof window === "undefined") return;
    if (!navItems.length) return;

    const nodes = navItems
      .map((item) => document.getElementById(fichaSectionAnchorId(item.id)))
      .filter((el): el is HTMLElement => Boolean(el));

    if (!nodes.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (Date.now() < programmaticScrollUntilRef.current) return;
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort(
            (a, b) =>
              (b.intersectionRatio ?? 0) - (a.intersectionRatio ?? 0),
          );
        const top = visible[0];
        if (!top?.target?.id) return;
        const id = top.target.id.replace(FICHA_SECTION_ANCHOR_PREFIX, "") as FichaNavSectionId;
        if (navItems.some((item) => item.id === id)) {
          setActiveSection(id);
        }
      },
      {
        root: null,
        rootMargin: "-20% 0px -55% 0px",
        threshold: [0.15, 0.35, 0.55],
      },
    );

    for (const node of nodes) observer.observe(node);
    return () => observer.disconnect();
  }, [viewMode, navItems]);

  return (
    <div className="flex flex-col items-stretch gap-4 print:hidden lg:flex-row lg:items-start lg:gap-5">
      <ClinicalRecordSectionNav
        items={navItems}
        viewMode={viewMode}
        activeSection={activeSection}
        onViewModeChange={setViewMode}
        onSelectSection={handleSelectSection}
      />
      <FormContentShell readOnly={readOnly}>
      {!hideCadastroSections && showSection("header") ? (
        <ToggleableSection
          id={fichaSectionAnchorId("header")}
          locked={sectionsLocked}
          {...sectionChrome("header")}
          title="Cabeçalho"
          icon={CLINICAL_RECORD_SECTION_ICONS.header}
          enabled={section("header")}
          onEnabledChange={(enabled) => setSectionEnabled("header", enabled)}
        onClear={() => clearModule("header")}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nome do profissional">
              <input
                type="text"
                autoCapitalize="characters"
                value={value.header.professionalName}
                onChange={(e) =>
                  updateHeader("professionalName", normalizeUppercase(e.target.value))
                }
                className={inputClass}
              />
            </Field>
            <Field label="Título">
              <input
                type="text"
                autoCapitalize="characters"
                value={value.header.professionalTitle}
                onChange={(e) =>
                  updateHeader("professionalTitle", normalizeUppercase(e.target.value))
                }
                className={inputClass}
              />
            </Field>
            <Field label="Registro">
              <input
                type="text"
                value={value.header.registration}
                onChange={(e) =>
                  updateHeader("registration", normalizeUppercase(e.target.value))
                }
                className={`${inputClass} uppercase`}
              />
            </Field>
            <Field label="Telefone do consultório">
              <input
                type="tel"
                inputMode="tel"
                value={value.header.phone}
                onChange={(e) =>
                  updateHeader("phone", formatPhoneMask(e.target.value))
                }
                className={inputClass}
              />
            </Field>
          </div>
        </ToggleableSection>
      ) : null}

      {!hideCadastroSections && showSection("logo") ? (
        <ToggleableSection
          id={fichaSectionAnchorId("logo")}
          locked={sectionsLocked}
          {...sectionChrome("logo")}
          title="Logo"
          icon={CLINICAL_RECORD_SECTION_ICONS.logo}
          enabled={section("logo")}
          onEnabledChange={(enabled) => setSectionEnabled("logo", enabled)}
        onClear={() => clearModule("logo")}
        >
          <LogoUrlField
            value={value.header.logoUrl}
            onChange={(logoUrl) => updateHeader("logoUrl", logoUrl)}
          />
        </ToggleableSection>
      ) : null}

      {showSection("patient") ? (
      <ToggleableSection
        id={fichaSectionAnchorId("patient")}
        locked={sectionsLocked}
        {...sectionChrome("patient")}
        title="Paciente"
        icon={CLINICAL_RECORD_SECTION_ICONS.patient}
        enabled={section("patient")}
        onEnabledChange={(enabled) => setSectionEnabled("patient", enabled)}
        onClear={() => clearModule("patient")}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome completo">
            <input
              type="text"
              autoCapitalize="characters"
              value={value.patient.fullName}
              onChange={(e) =>
                emit({
                  ...valueRef.current,
                  patient: {
                    ...valueRef.current.patient,
                    fullName: normalizeUppercase(e.target.value),
                  },
                })
              }
              className={inputClass}
            />
          </Field>
          <Field label="CPF">
            <input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="000.000.000-00"
              value={value.patient.cpf ?? ""}
              onChange={(e) =>
                emit({
                  ...valueRef.current,
                  patient: {
                    ...valueRef.current.patient,
                    cpf: formatCPF(e.target.value),
                  },
                })
              }
              className={inputClass}
            />
          </Field>
          <Field label="Data de nascimento">
            <ClinicalDateField
              value={value.patient.birthDate}
              onChange={(birthDate) =>
                emit({
                  ...valueRef.current,
                  patient: { ...valueRef.current.patient, birthDate },
                })
              }
              dialogTitle="Data de nascimento"
              yearSpan={120}
              disallowFuture
              allowClear
            />
          </Field>
          <Field label="Idade">
            <input
              type="text"
              readOnly
              tabIndex={-1}
              value={patientAge ? `${patientAge} anos` : ""}
              placeholder="Calculada pela data de nascimento"
              className={`${inputClass} bg-surface-container-low text-on-surface`}
              title="Calculada automaticamente a partir da data de nascimento"
            />
          </Field>
          <Field label="Telefone">
            <input
              type="tel"
              inputMode="tel"
              value={value.patient.phone}
              onChange={(e) =>
                emit({
                  ...valueRef.current,
                  patient: {
                    ...valueRef.current.patient,
                    phone: formatPhoneMask(e.target.value),
                  },
                })
              }
              className={inputClass}
            />
          </Field>
          <Field label="Profissão" asLabel={false}>
            <OccupationField
              value={value.patient.occupation}
              onChange={(occupation) =>
                emit({
                  ...valueRef.current,
                  patient: {
                    ...valueRef.current.patient,
                    occupation: normalizeUppercase(occupation),
                  },
                })
              }
            />
          </Field>
          <Field label="Cidade">
            <input
              type="text"
              autoComplete="address-level2"
              autoCapitalize="characters"
              placeholder="São Paulo"
              value={value.patient.city ?? ""}
              onChange={(e) =>
                emit({
                  ...valueRef.current,
                  patient: {
                    ...valueRef.current.patient,
                    city: normalizeUppercase(e.target.value),
                  },
                })
              }
              className={inputClass}
            />
          </Field>
        </div>
      </ToggleableSection>
      ) : null}

      {showSection("anamnesis") ? (
      <ToggleableSection
        id={fichaSectionAnchorId("anamnesis")}
        locked={sectionsLocked}
        {...sectionChrome("anamnesis")}
        title="Anamnese"
        subtitle="Motivo da consulta e histórico"
        icon={CLINICAL_RECORD_SECTION_ICONS.anamnesis}
        enabled={section("anamnesis")}
        onEnabledChange={(enabled) => setSectionEnabled("anamnesis", enabled)}
        onClear={() => clearModule("anamnesis")}
      >
        <AnamnesisFields
          value={value.anamnesis}
          onChange={(anamnesis) => emit({ ...valueRef.current, anamnesis })}
        />
      </ToggleableSection>
      ) : null}

      {showSection("visualAcuity") ? (
      <ToggleableSection
        id={fichaSectionAnchorId("visualAcuity")}
        locked={sectionsLocked}
        {...sectionChrome("visualAcuity")}
        title="Acuidade visual"
        subtitle="Sem correção, com correção e estenopeico"
        icon={CLINICAL_RECORD_SECTION_ICONS.visualAcuity}
        enabled={section("visualAcuity")}
        onEnabledChange={(enabled) =>
          setSectionEnabled("visualAcuity", enabled)
        }
        onClear={() => clearModule("visualAcuity")}
      >
        <VisualAcuityModuleFields
          value={value.visualAcuity}
          onChange={(visualAcuity) => emit({ ...valueRef.current, visualAcuity })}
        />
      </ToggleableSection>
      ) : null}

      {showSection("dnpDp") ? (
      <ToggleableSection
        id={fichaSectionAnchorId("dnpDp")}
        locked={sectionsLocked}
        {...sectionChrome("dnpDp")}
        title="DNP e distância interpupilar (DP)"
        icon={CLINICAL_RECORD_SECTION_ICONS.dnpDp}
        enabled={section("dnpDp")}
        onEnabledChange={(enabled) => setSectionEnabled("dnpDp", enabled)}
        onClear={() => clearModule("dnpDp")}
      >
        <DnpDpFields
          value={value.dnpDp}
          onChange={(dnpDp) =>
            emit(propagateDnpDpToRx({ ...valueRef.current, dnpDp }))
          }
        />
      </ToggleableSection>
      ) : null}

      {showSection("retinoscopy") ? (
      <ToggleableSection
        id={fichaSectionAnchorId("retinoscopy")}
        locked={sectionsLocked}
        {...sectionChrome("retinoscopy")}
        title="Retinoscopia / Autorefrator"
        kicker="Objetiva"
        subtitle="Medição pelo aparelho"
        accent="objective"
        icon={CLINICAL_RECORD_SECTION_ICONS.retinoscopy}
        enabled={section("retinoscopy")}
        onEnabledChange={(enabled) => setSectionEnabled("retinoscopy", enabled)}
        onClear={() => clearModule("retinoscopy")}
      >
        <div className="space-y-8">
          <DegreeFieldsSection
            title="Grau para longe"
            subtitle="Esférico, cilíndrico e eixo"
            distance="far"
            onClear={() =>
              emit(
                withRxFarTableUpdate(
                  valueRef.current,
                  "retinoscopy",
                  emptyPrescriptionTable(valueRef.current.retinoscopy.far),
                ),
              )
            }
          >
            <PrescriptionTableFields
              table={value.retinoscopy.far}
              hideDnpColumn
              allowClinicalNotes
              onTableChange={(far) =>
                emit(withRxFarTableUpdate(valueRef.current, "retinoscopy", far))
              }
            />
          </DegreeFieldsSection>
          <DegreeFieldsSection
            title="Grau para perto"
            subtitle="Adição sobre o grau de longe"
            distance="near"
            onClear={() =>
              emit({
                ...valueRef.current,
                retinoscopy: {
                  ...valueRef.current.retinoscopy,
                  nearAdd: emptyNearAdd(),
                },
              })
            }
          >
            <NearPrescriptionFields
              nearAdd={value.retinoscopy.nearAdd}
              onNearAddChange={(nearAdd) =>
                emit({
                  ...valueRef.current,
                  retinoscopy: { ...valueRef.current.retinoscopy, nearAdd },
                })
              }
            />
          </DegreeFieldsSection>
          <RefractionAcuityPairFields
            value={value.retinoscopy.acuity}
            notationFieldPrefix="retinoscopy"
            onChange={(acuity) =>
              emit({
                ...valueRef.current,
                retinoscopy: { ...valueRef.current.retinoscopy, acuity },
              })
            }
          />
        </div>
      </ToggleableSection>
      ) : null}

      {showSection("refraction") ? (
      <ToggleableSection
        id={fichaSectionAnchorId("refraction")}
        locked={sectionsLocked}
        {...sectionChrome("refraction")}
        title="Afinamento"
        kicker="Subjetiva"
        subtitle="Refinamento com o paciente"
        accent="subjective"
        icon={CLINICAL_RECORD_SECTION_ICONS.refraction}
        enabled={section("refraction")}
        onEnabledChange={(enabled) => setSectionEnabled("refraction", enabled)}
        onClear={() => clearModule("refraction")}
      >
        <div className="space-y-8">
          <DegreeFieldsSection
            title="Grau para longe"
            subtitle="Esférico, cilíndrico e eixo"
            distance="far"
            onClear={() =>
              emit(
                withRxFarTableUpdate(
                  valueRef.current,
                  "refraction",
                  emptyPrescriptionTable(valueRef.current.refraction.far),
                ),
              )
            }
          >
            <PrescriptionTableFields
              table={value.refraction.far}
              hideDnpColumn
              allowClinicalNotes
              onTableChange={(far) =>
                emit(withRxFarTableUpdate(valueRef.current, "refraction", far))
              }
            />
          </DegreeFieldsSection>
          <DegreeFieldsSection
            title="Grau para perto"
            subtitle="Adição sobre o grau de longe"
            distance="near"
            onClear={() =>
              emit({
                ...valueRef.current,
                refraction: {
                  ...valueRef.current.refraction,
                  nearAdd: emptyNearAdd(),
                },
              })
            }
          >
            <NearPrescriptionFields
              nearAdd={value.refraction.nearAdd}
              onNearAddChange={(nearAdd) =>
                emit({
                  ...valueRef.current,
                  refraction: { ...valueRef.current.refraction, nearAdd },
                })
              }
            />
          </DegreeFieldsSection>
          <RefractionAcuityPairFields
            value={value.refraction.acuity}
            notationFieldPrefix="refraction"
            onChange={(acuity) =>
              emit({
                ...valueRef.current,
                refraction: { ...valueRef.current.refraction, acuity },
              })
            }
          />
        </div>
      </ToggleableSection>
      ) : null}

      {showSection("iop") ? (
      <ToggleableSection
        id={fichaSectionAnchorId("iop")}
        locked={sectionsLocked}
        {...sectionChrome("iop")}
        title="Pressão intraocular (PIO)"
        subtitle="Medição em mmHg por olho"
        icon={CLINICAL_RECORD_SECTION_ICONS.iop}
        enabled={section("iop")}
        onEnabledChange={(enabled) => setSectionEnabled("iop", enabled)}
        onClear={() => clearModule("iop")}
      >
        <ClinicalRecordIopFields
          iopOd={value.exam.iopOd}
          iopOe={value.exam.iopOe}
          other={value.exam.other}
          onChange={(patch) =>
            emit({
              ...valueRef.current,
              exam: { ...valueRef.current.exam, ...patch },
            })
          }
        />
      </ToggleableSection>
      ) : null}

      {showSection("ophthalmicExam") ? (
      <ToggleableSection
        id={fichaSectionAnchorId("ophthalmicExam")}
        locked={sectionsLocked}
        {...sectionChrome("ophthalmicExam")}
        title="Exame oftalmológico"
        icon={CLINICAL_RECORD_SECTION_ICONS.ophthalmicExam}
        enabled={section("ophthalmicExam")}
        onEnabledChange={(enabled) =>
          setSectionEnabled("ophthalmicExam", enabled)
        }
        onClear={() => clearModule("ophthalmicExam")}
      >
        <OphthalmicExamFields
          value={value.ophthalmicExam}
          onChange={(ophthalmicExam) =>
            emit({ ...valueRef.current, ophthalmicExam })
          }
          sectionsLocked={sectionsLocked}
        />
      </ToggleableSection>
      ) : null}

      {showSection("diagnosis") ? (
      <ToggleableSection
        id={fichaSectionAnchorId("diagnosis")}
        locked={sectionsLocked}
        {...sectionChrome("diagnosis")}
        title="Observação"
        icon={CLINICAL_RECORD_SECTION_ICONS.diagnosis}
        enabled={section("diagnosis")}
        onEnabledChange={(enabled) => setSectionEnabled("diagnosis", enabled)}
        onClear={() => clearModule("diagnosis")}
      >
        <Field label="Observação">
          <ClinicalDraftTextarea
            uppercase
            value={value.conclusion.diagnosis}
            onChangeValue={(diagnosis) =>
              emit({
                ...valueRef.current,
                conclusion: {
                  ...valueRef.current.conclusion,
                  diagnosis,
                },
              })
            }
            rows={8}
            className={`min-h-[180px] ${textareaBaseClass}`}
          />
        </Field>
      </ToggleableSection>
      ) : null}

      {showSection("finalRx") ? (
      <ToggleableSection
        id={fichaSectionAnchorId("finalRx")}
        locked={sectionsLocked}
        {...sectionChrome("finalRx")}
        title="RX final"
        kicker="Receita"
        subtitle="Este grau é o que vai para a receita óptica"
        icon={CLINICAL_RECORD_SECTION_ICONS.finalRx}
        enabled={section("finalRx")}
        onEnabledChange={(enabled) => setSectionEnabled("finalRx", enabled)}
        onClear={() => clearModule("finalRx")}
      >
        <div className="space-y-8">
          <DegreeFieldsSection
            title="Grau para longe"
            subtitle="Vai para a receita — esférico, cilíndrico e eixo"
            distance="far"
            onClear={() =>
              emit(
                withRxFarTableUpdate(
                  valueRef.current,
                  "finalRx",
                  emptyPrescriptionTable(valueRef.current.finalRx.far),
                ),
              )
            }
          >
            <PrescriptionTableFields
              table={value.finalRx.far}
              hideDnpColumn
              onTableChange={(far) =>
                emit(withRxFarTableUpdate(valueRef.current, "finalRx", far))
              }
            />
          </DegreeFieldsSection>
          <DegreeFieldsSection
            title="Grau para perto"
            subtitle="Vai para a receita — adição (ADD) ou tabela de grau"
            distance="near"
            onClear={() =>
              emit({
                ...valueRef.current,
                finalRx: {
                  ...valueRef.current.finalRx,
                  near: emptyPrescriptionTable(value.finalRx.near),
                  nearAdd: emptyNearAdd(),
                },
              })
            }
          >
            <FinalRxNearFields
              finalRx={value.finalRx}
              farTable={value.finalRx.far}
              onChange={(finalRx) => emit({ ...valueRef.current, finalRx })}
            />
          </DegreeFieldsSection>
          <RefractionAcuityPairFields
            value={value.finalRx.acuity}
            notationFieldPrefix="finalRx"
            onChange={(acuity) =>
              emit({
                ...valueRef.current,
                finalRx: { ...valueRef.current.finalRx, acuity },
              })
            }
          />
          <Field label="Observação da receita">
            <ClinicalDraftTextarea
              uppercase
              value={value.finalRx.observation}
              onChangeValue={(observation) =>
                emit({
                  ...valueRef.current,
                  finalRx: {
                    ...valueRef.current.finalRx,
                    observation,
                  },
                })
              }
              rows={3}
              placeholder="Texto impresso na receita óptica (não vai para a conduta da ficha)…"
              className={textareaClass}
            />
          </Field>
        </div>
      </ToggleableSection>
      ) : null}

      {showSection("conduct") ? (
      <ToggleableSection
        id={fichaSectionAnchorId("conduct")}
        locked={sectionsLocked}
        {...sectionChrome("conduct")}
        title="Conduta"
        icon={CLINICAL_RECORD_SECTION_ICONS.conduct}
        enabled={section("conduct")}
        onEnabledChange={(enabled) => setSectionEnabled("conduct", enabled)}
        onClear={() => clearModule("conduct")}
      >
        <Field label="Orientações e conduta">
          <ClinicalDraftTextarea
            uppercase
            value={value.conclusion.conduct}
            onChangeValue={(conduct) =>
              emit({
                ...valueRef.current,
                conclusion: { ...valueRef.current.conclusion, conduct },
              })
            }
            rows={4}
            className={textareaClass}
          />
        </Field>
      </ToggleableSection>
      ) : null}

      {showSection("footer") ? (
      <ToggleableSection
        id={fichaSectionAnchorId("footer")}
        locked={sectionsLocked}
        {...sectionChrome("footer")}
        title="Rodapé"
        icon={CLINICAL_RECORD_SECTION_ICONS.footer}
        enabled={section("footer")}
        onEnabledChange={(enabled) => setSectionEnabled("footer", enabled)}
        onClear={() => clearModule("footer")}
      >
        <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Cidade">
              <input
                type="text"
                autoCapitalize="characters"
                value={value.footer.city}
                onChange={(e) =>
                  emit({
                    ...valueRef.current,
                    footer: {
                      ...valueRef.current.footer,
                      city: normalizeUppercase(e.target.value),
                    },
                  })
                }
                className={inputClass}
              />
            </Field>
            <Field label="Data da consulta">
              <ClinicalDateField
                value={value.footer.date}
                onChange={(date) =>
                  emit({
                    ...valueRef.current,
                    footer: { ...valueRef.current.footer, date },
                  })
                }
                dialogTitle="Data da consulta"
                yearSpan={40}
                disallowFuture
              />
            </Field>
          </div>
      </ToggleableSection>
      ) : null}

      {hidePaperFormat || !showSection("paper") ? null : (
        <SettingsSection
          id={fichaSectionAnchorId("paper")}
          title="Formato do papel"
          icon={CLINICAL_PAPER_FORMAT_ICON}
          {...sectionChrome("paper")}
          onClear={() => emit({ ...valueRef.current, paperSize: "a4" })}
        >
          <div className="flex gap-3" role="group" aria-label="Formato do papel">
            {(
              [
                { id: "a4" as const, label: "A4" },
                { id: "a5" as const, label: "A5" },
              ] as const
            ).map((option) => {
              const selected = value.paperSize === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setPaperSize(option.id)}
                  className={`cursor-pointer rounded-md border px-4 py-2 text-sm font-medium transition-colors ${
                    selected
                      ? "border-on-surface bg-on-surface text-surface"
                      : "border-outline-variant bg-surface-container-lowest text-on-surface hover:border-outline"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </SettingsSection>
      )}

      {hideExportActions && !onPreview ? null : (
        <DocumentExportActions
          onPrint={hideExportActions ? undefined : handlePrint}
          onExportPdf={hideExportActions ? undefined : handleExportPdf}
          onPreview={onPreview}
          isExporting={isExportingPdf}
          isPrinting={isPrinting}
          exportError={exportPdfError}
          actionsDisabled={Boolean(cylinderAxisError)}
        />
      )}
      </FormContentShell>
    </div>
  );
}

function FormContentShell({
  readOnly,
  children,
}: {
  readOnly: boolean
  children: ReactNode
}) {
  const shellClass =
    "uppercase [&_input[type=url]]:normal-case m-0 flex min-w-0 flex-1 flex-col gap-4 border-0 p-0 pb-8 sm:gap-6 sm:pb-6"

  if (readOnly) {
    return (
      <fieldset disabled className={shellClass}>
        {children}
      </fieldset>
    )
  }
  return <div className={shellClass}>{children}</div>
}
