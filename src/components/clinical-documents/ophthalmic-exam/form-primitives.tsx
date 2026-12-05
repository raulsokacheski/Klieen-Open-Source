"use client";

import {
  EyeBadge,
  EyeColumnHeader,
  eyeInputFocus,
} from "@/components/clinical-documents/eye-ui";
import {
  ClinicalDraftInput,
  ClinicalDraftTextarea,
} from "@/components/clinical-documents/clinical-record/ClinicalDraftText";

const cellInputClass =
  "w-full min-w-0 rounded border border-outline-variant/40 bg-surface-container-lowest px-2 py-1.5 text-center text-sm tabular-nums outline-none";

const cellTextareaClass =
  "w-full min-w-0 resize-y rounded border border-outline-variant/40 bg-surface-container-lowest px-2 py-1.5 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary/40";

export function ExamModuleHeader({
  title,
  italic = false,
}: {
  title: string;
  italic?: boolean;
}) {
  return (
    <div
      className={`rounded-t-lg bg-on-surface px-2 py-2 text-center text-sm font-bold tracking-wide text-surface ${
        italic ? "italic" : "uppercase"
      }`}
    >
      {title}
    </div>
  );
}

export function ExamCellInput({
  value,
  onChange,
  placeholder,
  className = "",
  eye,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  /** Optional OD/OE focus tint */
  eye?: "od" | "oe";
}) {
  const focusClass = eye
    ? eyeInputFocus(eye)
    : "focus:border-primary focus:ring-1 focus:ring-primary/40";

  return (
    <ClinicalDraftInput
      type="text"
      uppercase
      value={value}
      onChangeValue={onChange}
      placeholder={placeholder}
      className={`${cellInputClass} ${focusClass} ${className}`}
    />
  );
}

export function ExamCellTextarea({
  value,
  onChange,
  rows = 2,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  placeholder?: string;
}) {
  return (
    <ClinicalDraftTextarea
      uppercase
      value={value}
      onChangeValue={onChange}
      rows={rows}
      placeholder={placeholder}
      className={cellTextareaClass}
    />
  );
}

export function EyeColumnHeaders() {
  return (
    <div className="grid grid-cols-[minmax(6.5rem,1fr)_1fr_1fr] gap-2 overflow-hidden rounded-t-md border-b border-outline-variant/40">
      <span className="bg-surface-container-lowest px-1.5 py-2" />
      <EyeColumnHeader eye="od" className="rounded-none" />
      <EyeColumnHeader eye="oe" className="rounded-none" />
    </div>
  );
}

export function EyeRowLabel({ eye }: { eye: "od" | "oe" }) {
  return <EyeBadge eye={eye} />;
}
