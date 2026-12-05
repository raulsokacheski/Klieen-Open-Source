"use client";

import { LastExamRecencyField } from "@/components/clinical-documents/LastExamRecencyField";
import { LensesInUseField } from "@/components/clinical-documents/LensesInUseField";
import { ClinicalDraftTextarea } from "@/components/clinical-documents/clinical-record/ClinicalDraftText";
import type { ClinicalRecordPayload } from "@/lib/clinical-documents/types/clinical-record";
import { useRef, type ReactNode } from "react";

type Anamnesis = ClinicalRecordPayload["anamnesis"];

type AnamnesisFieldsProps = {
  value: Anamnesis;
  onChange: (next: Anamnesis) => void;
};

const textareaClass =
  "w-full resize-y rounded-md border-2 border-transparent bg-surface-container-low px-3 py-2 text-sm leading-relaxed text-on-surface outline-none transition-colors focus:border-primary focus:bg-surface-container-lowest focus:ring-0";

function Group({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3 rounded-xl border border-outline-variant/45 bg-surface-container-lowest p-3 sm:p-4">
      <header className="border-b border-outline-variant/30 pb-2">
        <p className="text-sm font-semibold tracking-wide text-on-surface">
          {title}
        </p>
        {subtitle ? (
          <p className="text-[11px] leading-snug text-on-surface-variant">
            {subtitle}
          </p>
        ) : null}
      </header>
      {children}
    </section>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-on-surface-variant">
        {label}
      </span>
      {children}
    </label>
  );
}

/** Anamnese da ficha: contexto, queixa e histórias em grupos. */
export function AnamnesisFields({ value, onChange }: AnamnesisFieldsProps) {
  const valueRef = useRef(value)
  valueRef.current = value
  const patch = (partial: Partial<Anamnesis>) =>
    onChange({ ...valueRef.current, ...partial });

  return (
    <div className="space-y-5">
      <Group
        title="Contexto"
        subtitle="Último exame e lentes que o paciente usa hoje"
      >
        <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
          <LastExamRecencyField
            value={value.lastExamDate}
            onChange={(lastExamDate) => patch({ lastExamDate })}
          />
          <LensesInUseField
            value={value.lensesInUse}
            onChange={(lensesInUse) => patch({ lensesInUse })}
          />
        </div>
      </Group>

      <Group
        title="Queixa principal"
        subtitle="Motivo da consulta, nas palavras do paciente"
      >
        <ClinicalDraftTextarea
          uppercase
          value={value.chiefComplaint}
          onChangeValue={(chiefComplaint) => patch({ chiefComplaint })}
          rows={4}
          placeholder="Ex.: dificuldade para perto, cefaleia no fim do dia…"
          className={`min-h-[112px] ${textareaClass}`}
          aria-label="Queixa principal"
        />
      </Group>

      <Group title="Leisometria" subtitle="Anotações de leisometria">
        <ClinicalDraftTextarea
          uppercase
          value={value.leisometria}
          onChangeValue={(leisometria) => patch({ leisometria })}
          rows={3}
          placeholder="Digite as observações de leisometria…"
          className={`min-h-[88px] ${textareaClass}`}
          aria-label="Leisometria"
        />
      </Group>

      <Group
        title="Histórias"
        subtitle="Antecedentes oculares e de saúde geral"
      >
        <div className="grid gap-4 lg:grid-cols-2">
          <Field label="História ocular">
            <ClinicalDraftTextarea
              uppercase
              value={value.ocularHistory}
              onChangeValue={(ocularHistory) => patch({ ocularHistory })}
              rows={5}
              placeholder="Cirurgias, trauma, doenças oculares, histórico familiar…"
              className={`min-h-[120px] ${textareaClass}`}
            />
          </Field>
          <Field label="História geral">
            <ClinicalDraftTextarea
              uppercase
              value={value.generalHistory}
              onChangeValue={(generalHistory) => patch({ generalHistory })}
              rows={5}
              placeholder="Diabetes, hipertensão, medicações, alergias…"
              className={`min-h-[120px] ${textareaClass}`}
            />
          </Field>
        </div>
      </Group>
    </div>
  );
}
