"use client";

import { VersionMuscleLabel } from "@/components/clinical-documents/ophthalmic-exam/VersionMuscleLabel";
import { VersionsDiagramLayout } from "@/components/clinical-documents/ophthalmic-exam/VersionsDiagramLayout";
import { VersionsEntryControls } from "@/components/clinical-documents/ophthalmic-exam/VersionsEntryControls";
import type { ReactNode } from "react";
import type { VersionsDiagram } from "@/lib/clinical-documents/types/ophthalmic-exam";

type VersionsDiagramFieldProps = {
  diagram: VersionsDiagram;
  onChange: (diagram: VersionsDiagram) => void;
  /** Campo de texto livre (Obs.) renderizado acima dos controles. */
  obsField: ReactNode;
};

export function VersionsDiagramField({
  diagram,
  onChange,
  obsField,
}: VersionsDiagramFieldProps) {
  return (
    <div className="space-y-3">
      <VersionsDiagramLayout
        diagram={diagram}
        renderSlot={({ label, value }) => (
          <VersionMuscleLabel label={label} value={value} />
        )}
      />
      {obsField}
      <VersionsEntryControls diagram={diagram} onChange={onChange} />
    </div>
  );
}
