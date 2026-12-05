import { propagateDnpDpToRx } from "@/lib/clinical-documents/format/clinical-dnp-sync";
import {
  createEmptyClinicalRecord,
  defaultVisualAcuitySection,
  emptyRefractionAcuityPair,
  normalizeClinicalDnpDp,
  normalizeClinicalFinalRx,
  type ClinicalRecordPayload,
  type ClinicalRecordSectionId,
} from "@/lib/clinical-documents/types/clinical-record";
import { emptyNearAdd, emptyPrescriptionTable } from "@/lib/clinical-documents/types/prescription";

/** Limpa só os dados de um módulo da ficha (demais módulos intactos). */
export function clearClinicalRecordModule(
  record: ClinicalRecordPayload,
  id: ClinicalRecordSectionId,
): ClinicalRecordPayload {
  const empty = createEmptyClinicalRecord();

  switch (id) {
    case "header":
      return {
        ...record,
        header: {
          ...empty.header,
          logoUrl: record.header.logoUrl,
        },
      };
    case "logo":
      return {
        ...record,
        header: { ...record.header, logoUrl: "" },
      };
    case "patient":
      return { ...record, patient: empty.patient };
    case "anamnesis":
      return { ...record, anamnesis: empty.anamnesis };
    case "visualAcuity":
      return { ...record, visualAcuity: defaultVisualAcuitySection() };
    case "dnpDp":
      return propagateDnpDpToRx({
        ...record,
        dnpDp: normalizeClinicalDnpDp(),
      });
    case "retinoscopy":
      return propagateDnpDpToRx({
        ...record,
        retinoscopy: {
          far: emptyPrescriptionTable(),
          near: emptyPrescriptionTable(),
          nearAdd: emptyNearAdd(),
          acuity: emptyRefractionAcuityPair(),
        },
      });
    case "refraction":
      return propagateDnpDpToRx({
        ...record,
        refraction: {
          far: emptyPrescriptionTable(),
          near: emptyPrescriptionTable(),
          nearAdd: emptyNearAdd(),
          acuity: emptyRefractionAcuityPair(),
        },
      });
    case "diagnosis":
      return {
        ...record,
        conclusion: { ...record.conclusion, diagnosis: "" },
      };
    case "finalRx":
      return propagateDnpDpToRx({
        ...record,
        finalRx: normalizeClinicalFinalRx(),
      });
    case "iop":
      return { ...record, exam: empty.exam };
    case "ophthalmicExam":
      return {
        ...record,
        ophthalmicExam: {
          ...empty.ophthalmicExam,
          sections: record.ophthalmicExam.sections,
        },
      };
    case "conduct":
      return {
        ...record,
        conclusion: { ...record.conclusion, conduct: "" },
      };
    case "footer":
      return { ...record, footer: empty.footer };
    default: {
      const _exhaustive: never = id;
      return _exhaustive;
    }
  }
}
