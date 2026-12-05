import type { ClinicalRecordIopPrintData } from "@/components/clinical-documents/ophthalmic-exam/build-ophthalmic-exam-print-blocks";
import {
  buildOphthalmicExamPrintBlocks,
} from "@/components/clinical-documents/ophthalmic-exam/build-ophthalmic-exam-print-blocks";
import type { OphthalmicExamModule } from "@/lib/clinical-documents/types/ophthalmic-exam";

export function OphthalmicExamPrintPage({
  exam,
  iop,
}: {
  exam: OphthalmicExamModule;
  iop?: ClinicalRecordIopPrintData;
}) {
  const blocks = buildOphthalmicExamPrintBlocks(exam, iop);

  return (
    <div className="oph-exam-print-block space-y-1 text-black">
      {blocks.map((block) => (
        <div key={block.id}>{block.node}</div>
      ))}
    </div>
  );
}

export type { ClinicalRecordIopPrintData } from "@/components/clinical-documents/ophthalmic-exam/build-ophthalmic-exam-print-blocks";
