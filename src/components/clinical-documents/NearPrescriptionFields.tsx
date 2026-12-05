"use client";

import { NearAddFields } from "@/components/clinical-documents/NearAddFields";
import type { NearAdd } from "@/lib/clinical-documents/types/prescription";

type NearPrescriptionFieldsProps = {
  nearAdd: NearAdd;
  onNearAddChange: (next: NearAdd) => void;
  /** Objetiva/afinamento: aceita ? e notas curtas na ADD. */
  allowClinicalNotes?: boolean;
};

/**
 * Grau de perto em refração objetiva/subjetiva: somente ADD
 * (única ou separada OD/OE) — sem modo tabela.
 */
export function NearPrescriptionFields({
  nearAdd,
  onNearAddChange,
  allowClinicalNotes = true,
}: NearPrescriptionFieldsProps) {
  return (
    <NearAddFields
      value={nearAdd}
      onChange={onNearAddChange}
      allowClinicalNotes={allowClinicalNotes}
    />
  );
}
