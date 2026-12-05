"use client";

import {
  VERSION_EYE_OPTIONS,
  VERSION_MUSCLE_OPTIONS,
  VERSION_SEVERITY_OPTIONS,
  versionDiagramKey,
  type VersionEye,
  type VersionMuscle,
  type VersionsDiagram,
  type VersionSeverity,
} from "@/lib/clinical-documents/types/ophthalmic-exam";
import { useState } from "react";

const chipClass =
  "cursor-pointer rounded-md border px-2.5 py-1 text-center text-xs font-medium transition-colors";

type VersionsEntryControlsProps = {
  diagram: VersionsDiagram;
  onChange: (diagram: VersionsDiagram) => void;
};

export function VersionsEntryControls({
  diagram,
  onChange,
}: VersionsEntryControlsProps) {
  const [eye, setEye] = useState<VersionEye>("od");
  const [muscle, setMuscle] = useState<VersionMuscle>("rl");

  const activeKey = versionDiagramKey(eye, muscle);
  const activeValue = diagram[activeKey];

  const setSeverity = (severity: VersionSeverity) => {
    onChange({
      ...diagram,
      [activeKey]: severity,
    });
  };

  return (
    <div className="space-y-2 rounded-lg border border-outline-variant/40 bg-surface-container-low p-2">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
        Registrar no diagrama
      </p>

      <div className="space-y-1">
        <span className="text-xs font-medium text-on-surface">Olho</span>
        <div className="flex gap-1.5">
          {VERSION_EYE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`${chipClass} flex-1 ${
                eye === opt.value
                  ? "border-on-surface bg-on-surface text-surface"
                  : "border-outline-variant bg-surface-container-lowest text-on-surface hover:border-outline"
              }`}
              onClick={() => setEye(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <span className="text-xs font-medium text-on-surface">Músculo</span>
        <div className="flex flex-wrap gap-1">
          {VERSION_MUSCLE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`${chipClass} min-w-[2.25rem] ${
                muscle === opt.value
                  ? "border-on-surface bg-on-surface text-surface"
                  : "border-outline-variant bg-surface-container-lowest text-on-surface hover:border-outline"
              }`}
              onClick={() => setMuscle(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <span className="text-xs font-medium text-on-surface">
          Gravidade ({VERSION_EYE_OPTIONS.find((e) => e.value === eye)?.label}{" "}
          · {VERSION_MUSCLE_OPTIONS.find((m) => m.value === muscle)?.label})
        </span>
        <div className="flex flex-wrap gap-1">
          {VERSION_SEVERITY_OPTIONS.map((opt) => {
            const selected = activeValue === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                className={`${chipClass} ${
                  selected
                    ? "border-on-surface bg-on-surface text-surface"
                    : "border-outline-variant bg-surface-container-lowest text-on-surface hover:border-outline"
                }`}
                onClick={() => setSeverity(selected ? "" : opt.value)}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
