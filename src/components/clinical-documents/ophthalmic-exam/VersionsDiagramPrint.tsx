import { VersionMuscleLabel } from "@/components/clinical-documents/ophthalmic-exam/VersionMuscleLabel";
import { VersionsDiagramLayout } from "@/components/clinical-documents/ophthalmic-exam/VersionsDiagramLayout";
import type { VersionsDiagram } from "@/lib/clinical-documents/types/ophthalmic-exam";

type VersionsDiagramPrintProps = {
  diagram: VersionsDiagram;
};

export function VersionsDiagramPrint({ diagram }: VersionsDiagramPrintProps) {
  return (
    <VersionsDiagramLayout
      variant="print"
      diagram={diagram}
      renderSlot={({ label, value }) => (
        <VersionMuscleLabel label={label} value={value} isPrint />
      )}
    />
  );
}
