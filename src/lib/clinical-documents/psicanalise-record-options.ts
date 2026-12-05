import type {
  PatientSex,
  ReferralSource,
  WorkStatus,
  YesNoAnswer,
} from '@/lib/clinical-documents/types/psicanalise-record'

export const YES_NO_OPTIONS: ReadonlyArray<{ value: YesNoAnswer; label: string }> = [
  { value: 'yes', label: 'Sim' },
  { value: 'no', label: 'Não' },
]

export const PATIENT_SEX_OPTIONS: ReadonlyArray<{ value: PatientSex; label: string }> = [
  { value: 'female', label: 'Feminino' },
  { value: 'male', label: 'Masculino' },
]

export const REFERRAL_SOURCE_OPTIONS: ReadonlyArray<{ value: ReferralSource; label: string }> = [
  { value: 'self', label: 'Iniciativa própria' },
  { value: 'doctor-psychologist', label: 'Médico/Psicólogo' },
  { value: 'school-company', label: 'Escola/Empresa' },
  { value: 'other', label: 'Outros' },
]

export const WORK_STATUS_OPTIONS: ReadonlyArray<{ value: WorkStatus; label: string }> = [
  { value: 'active', label: 'Ativo' },
  { value: 'unemployed', label: 'Desempregado' },
  { value: 'leave', label: 'Licenciado' },
  { value: 'retired', label: 'Aposentado' },
]

export const RISK_MARKER_OPTIONS = [
  { value: 'suicidalIdeation', label: 'Ideação suicida (atual ou histórico)' },
  { value: 'suicideAttemptHistory', label: 'Histórico de autoextermínio' },
  { value: 'familyViolenceOrAbuse', label: 'Violência familiar/abuso (atual ou histórico)' },
  { value: 'severePsychosomaticSymptoms', label: 'Sintomas psicossomáticos graves' },
  { value: 'recentGriefOrAcuteCrisis', label: 'Luto recente ou crise situacional aguda' },
] as const
