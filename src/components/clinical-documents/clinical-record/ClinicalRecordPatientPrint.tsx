import { formatDeclarationDate } from "@/lib/clinical-documents/format/declaration-format";
import { ageFromBirthDate } from "@/lib/clinical-documents/format/clinical-record-format";
import { formatPhoneMask } from "@/lib/clinical-documents/format/prescription-format";
import type { ClinicalRecordPayload } from "@/lib/clinical-documents/types/clinical-record";

type ClinicalRecordPatientPrintProps = {
  patient: ClinicalRecordPayload["patient"];
};

/** Identificação do paciente repetida em cada folha da ficha. */
export function ClinicalRecordPatientPrint({
  patient,
}: ClinicalRecordPatientPrintProps) {
  const age = ageFromBirthDate(patient.birthDate);

  return (
    <div className="clinical-patient-grid mb-2 grid grid-cols-12 gap-x-1 gap-y-0.5 text-[9px] leading-tight">
      <p className="col-span-5">
        <span className="font-semibold">Paciente: </span>
        {patient.fullName || "—"}
      </p>
      <p className="col-span-3">
        <span className="font-semibold">Nasc.: </span>
        {formatDeclarationDate(patient.birthDate)}
        {age ? ` (${age}a)` : ""}
      </p>
      <p className="col-span-4">
        <span className="font-semibold">Tel.: </span>
        {patient.phone ? formatPhoneMask(patient.phone) : "—"}
      </p>
      <p className="col-span-6">
        <span className="font-semibold">Profissão: </span>
        {patient.occupation || "—"}
      </p>
      <p className="col-span-3">
        <span className="font-semibold">Cidade: </span>
        {patient.city || "—"}
      </p>
      <p className="col-span-3">
        <span className="font-semibold">CPF: </span>
        {patient.cpf || "—"}
      </p>
    </div>
  );
}
