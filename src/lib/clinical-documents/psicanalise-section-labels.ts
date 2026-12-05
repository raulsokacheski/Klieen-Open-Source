import type { PsicanaliseRecordSectionId } from '@/lib/clinical-documents/types/psicanalise-record'

export const PSICANALISE_SECTION_LABELS: Record<PsicanaliseRecordSectionId, string> = {
  patientIdentification: 'Identificação do paciente',
  referralAndComplaint: 'Encaminhamento e demanda',
  clinicalHistory: 'Histórico clínico',
  riskMarkers: 'Indicadores de atenção',
  lifeAndAgreement: 'História de vida e acordo terapêutico',
}
