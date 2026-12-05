"use client";

import { ExamFindingCellPicker } from "@/components/clinical-documents/ophthalmic-exam/ExamFindingCellPicker";
import { ExamModuleHeader } from "@/components/clinical-documents/ophthalmic-exam/form-primitives";
import {
  ACA_METHOD_OPTIONS,
  ACA_RESULT_OPTIONS,
  ISHIHARA_RESULT_OPTIONS,
  STEREOPSIS_METHOD_OPTIONS,
  STEREOPSIS_RESULT_OPTIONS,
  type IshiharaTest,
  type ResultMethodTest,
} from "@/lib/clinical-documents/types/ophthalmic-exam";

type ResultMethodModuleFieldsProps = {
  title: string;
  value: ResultMethodTest;
  onChange: (value: ResultMethodTest) => void;
  hideHeader?: boolean;
  /** Estereopsia (padrão) ou AC/A — define as listas da roleta. */
  variant?: "stereopsis" | "aca";
};

export function ResultMethodModuleFields({
  title,
  value,
  onChange,
  hideHeader = false,
  variant = "stereopsis",
}: ResultMethodModuleFieldsProps) {
  const resultOptions =
    variant === "aca" ? ACA_RESULT_OPTIONS : STEREOPSIS_RESULT_OPTIONS;
  const methodOptions =
    variant === "aca" ? ACA_METHOD_OPTIONS : STEREOPSIS_METHOD_OPTIONS;

  return (
    <div
      className={
        hideHeader ? "bg-surface-container-lowest" : "overflow-hidden rounded-lg border border-outline-variant/40"
      }
    >
      {hideHeader ? null : <ExamModuleHeader title={title} italic />}
      <div className="grid grid-cols-2 divide-x divide-outline-variant/40 bg-surface-container-lowest">
        <div className="block p-2.5 text-sm">
          <span className="font-medium text-on-surface">Resultado:</span>
          <div className="mt-1">
            <ExamFindingCellPicker
              value={value.resultado}
              onChange={(resultado) => onChange({ ...value, resultado })}
              options={resultOptions}
              title={`${title} — resultado`}
              widthPx={150}
            />
          </div>
        </div>
        <div className="block p-2.5 text-sm">
          <span className="font-medium text-on-surface">Método:</span>
          <div className="mt-1">
            <ExamFindingCellPicker
              value={value.metodo}
              onChange={(metodo) => onChange({ ...value, metodo })}
              options={methodOptions}
              title={`${title} — método`}
              widthPx={140}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

type IshiharaModuleFieldsProps = {
  value: IshiharaTest;
  onChange: (value: IshiharaTest) => void;
  hideHeader?: boolean;
};

export function IshiharaModuleFields({
  value,
  onChange,
  hideHeader = false,
}: IshiharaModuleFieldsProps) {
  return (
    <div
      className={
        hideHeader ? "bg-surface-container-lowest" : "overflow-hidden rounded-lg border border-outline-variant/40"
      }
    >
      {hideHeader ? null : <ExamModuleHeader title="Ishihara" italic />}
      <div className="block bg-surface-container-lowest p-2.5 text-sm">
        <span className="font-medium text-on-surface">Resultado:</span>
        <div className="mt-1">
          <ExamFindingCellPicker
            value={value.resultado}
            onChange={(resultado) => onChange({ resultado })}
            options={ISHIHARA_RESULT_OPTIONS}
            title="Ishihara — resultado"
            widthPx={160}
          />
        </div>
      </div>
    </div>
  );
}
