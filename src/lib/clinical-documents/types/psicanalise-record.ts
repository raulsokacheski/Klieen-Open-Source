import type { DocumentHeader, PaperSize } from './prescription'

export type YesNoAnswer = '' | 'yes' | 'no'

export type ReferralSource =
  | ''
  | 'self'
  | 'doctor-psychologist'
  | 'school-company'
  | 'other'

export type PatientSex = '' | 'female' | 'male'

export type WorkStatus = '' | 'active' | 'unemployed' | 'leave' | 'retired'

export type PsicanaliseRecordSectionId =
  | 'patientIdentification'
  | 'referralAndComplaint'
  | 'clinicalHistory'
  | 'riskMarkers'
  | 'lifeAndAgreement'

export const PSICANALISE_SECTION_IDS = [
  'patientIdentification',
  'referralAndComplaint',
  'clinicalHistory',
  'riskMarkers',
  'lifeAndAgreement',
] as const satisfies readonly PsicanaliseRecordSectionId[]

export type PsicanaliseRecordSections = Record<PsicanaliseRecordSectionId, boolean>

export function defaultPsicanaliseRecordSections(): PsicanaliseRecordSections {
  return PSICANALISE_SECTION_IDS.reduce(
    (acc, id) => {
      acc[id] = true
      return acc
    },
    {} as PsicanaliseRecordSections,
  )
}

export function normalizePsicanaliseRecordSections(
  stored?: Partial<PsicanaliseRecordSections> | Record<string, unknown> | null,
): PsicanaliseRecordSections {
  const defaults = defaultPsicanaliseRecordSections()
  if (!stored || typeof stored !== 'object') return defaults
  const out = { ...defaults }
  for (const id of PSICANALISE_SECTION_IDS) {
    if (typeof stored[id] === 'boolean') {
      out[id] = stored[id]
    }
  }
  return out
}

export type PsicanaliseRecordPayload = {
  paperSize: PaperSize
  sections: PsicanaliseRecordSections
  header: DocumentHeader
  patient: {
    fullName: string
    phone: string
    birthDate: string
    occupation: string
    sex: PatientSex
    address: string
  }
  firstAppointmentDate: string
  referral: {
    source: ReferralSource
    reason: string
  }
  chiefComplaint: string
  previousTreatment: {
    answer: YesNoAnswer
    duration: string
    interruptionReason: string
  }
  familyHistory: string
  psychiatricMedication: YesNoAnswer
  substanceUse: {
    answer: YesNoAnswer
    frequency: string
  }
  hospitalization: {
    answer: YesNoAnswer
    whenAndWhere: string
  }
  riskMarkers: {
    suicidalIdeation: boolean
    suicideAttemptHistory: boolean
    familyViolenceOrAbuse: boolean
    severePsychosomaticSymptoms: boolean
    recentGriefOrAcuteCrisis: boolean
  }
  lifeHistory: {
    childhoodAndAdolescence: string
    affectiveLifeAndSexuality: string
    routineSleepAndNutrition: string
  }
  work: {
    status: WorkStatus
    duration: string
  }
  clinicalImpressions: {
    transferenceAndCountertransference: string
    speechAndPosture: string
  }
  therapeuticAgreement: {
    frequency: string
    schedule: string
    sessionValue: string
    absencePolicyAgreed: YesNoAnswer
  }
  footer: {
    city: string
    date: string
  }
}

export function createEmptyPsicanaliseRecord(): PsicanaliseRecordPayload {
  return {
    paperSize: 'a4',
    sections: defaultPsicanaliseRecordSections(),
    header: {
      logoUrl: '',
      professionalName: '',
      professionalTitle: '',
      registration: '',
      phone: '',
    },
    patient: {
      fullName: '',
      phone: '',
      birthDate: '',
      occupation: '',
      sex: '',
      address: '',
    },
    firstAppointmentDate: new Date().toISOString().slice(0, 10),
    referral: {
      source: '',
      reason: '',
    },
    chiefComplaint: '',
    previousTreatment: {
      answer: '',
      duration: '',
      interruptionReason: '',
    },
    familyHistory: '',
    psychiatricMedication: '',
    substanceUse: {
      answer: '',
      frequency: '',
    },
    hospitalization: {
      answer: '',
      whenAndWhere: '',
    },
    riskMarkers: {
      suicidalIdeation: false,
      suicideAttemptHistory: false,
      familyViolenceOrAbuse: false,
      severePsychosomaticSymptoms: false,
      recentGriefOrAcuteCrisis: false,
    },
    lifeHistory: {
      childhoodAndAdolescence: '',
      affectiveLifeAndSexuality: '',
      routineSleepAndNutrition: '',
    },
    work: {
      status: '',
      duration: '',
    },
    clinicalImpressions: {
      transferenceAndCountertransference: '',
      speechAndPosture: '',
    },
    therapeuticAgreement: {
      frequency: '',
      schedule: '',
      sessionValue: '',
      absencePolicyAgreed: '',
    },
    footer: {
      city: '',
      date: new Date().toISOString().slice(0, 10),
    },
  }
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function asYesNo(value: unknown): YesNoAnswer {
  return value === 'yes' || value === 'no' ? value : ''
}

function asBool(value: unknown): boolean {
  return value === true
}

export function normalizePsicanaliseRecordPayload(
  raw: Record<string, unknown> | PsicanaliseRecordPayload | null | undefined,
): PsicanaliseRecordPayload {
  const base = createEmptyPsicanaliseRecord()
  if (!raw || typeof raw !== 'object') return base

  const patient =
    raw.patient && typeof raw.patient === 'object'
      ? (raw.patient as Record<string, unknown>)
      : {}
  const referral =
    raw.referral && typeof raw.referral === 'object'
      ? (raw.referral as Record<string, unknown>)
      : {}
  const previousTreatment =
    raw.previousTreatment && typeof raw.previousTreatment === 'object'
      ? (raw.previousTreatment as Record<string, unknown>)
      : {}
  const substanceUse =
    raw.substanceUse && typeof raw.substanceUse === 'object'
      ? (raw.substanceUse as Record<string, unknown>)
      : {}
  const hospitalization =
    raw.hospitalization && typeof raw.hospitalization === 'object'
      ? (raw.hospitalization as Record<string, unknown>)
      : {}
  const riskMarkers =
    raw.riskMarkers && typeof raw.riskMarkers === 'object'
      ? (raw.riskMarkers as Record<string, unknown>)
      : {}
  const lifeHistory =
    raw.lifeHistory && typeof raw.lifeHistory === 'object'
      ? (raw.lifeHistory as Record<string, unknown>)
      : {}
  const work =
    raw.work && typeof raw.work === 'object'
      ? (raw.work as Record<string, unknown>)
      : {}
  const clinicalImpressions =
    raw.clinicalImpressions && typeof raw.clinicalImpressions === 'object'
      ? (raw.clinicalImpressions as Record<string, unknown>)
      : {}
  const therapeuticAgreement =
    raw.therapeuticAgreement && typeof raw.therapeuticAgreement === 'object'
      ? (raw.therapeuticAgreement as Record<string, unknown>)
      : {}
  const header =
    raw.header && typeof raw.header === 'object'
      ? (raw.header as Record<string, unknown>)
      : {}
  const footer =
    raw.footer && typeof raw.footer === 'object'
      ? (raw.footer as Record<string, unknown>)
      : {}

  return {
    ...base,
    paperSize: raw.paperSize === 'a5' ? 'a5' : 'a4',
    sections: normalizePsicanaliseRecordSections(
      raw.sections as Partial<PsicanaliseRecordSections> | undefined,
    ),
    header: {
      logoUrl: asString(header.logoUrl),
      professionalName: asString(header.professionalName),
      professionalTitle: asString(header.professionalTitle),
      registration: asString(header.registration),
      phone: asString(header.phone),
    },
    patient: {
      fullName: asString(patient.fullName),
      phone: asString(patient.phone),
      birthDate: asString(patient.birthDate),
      occupation: asString(patient.occupation),
      sex:
        patient.sex === 'female' || patient.sex === 'male'
          ? patient.sex
          : '',
      address: asString(patient.address),
    },
    firstAppointmentDate: asString(raw.firstAppointmentDate) || base.firstAppointmentDate,
    referral: {
      source: referral.source as ReferralSource,
      reason: asString(referral.reason),
    },
    chiefComplaint: asString(raw.chiefComplaint),
    previousTreatment: {
      answer: asYesNo(previousTreatment.answer),
      duration: asString(previousTreatment.duration),
      interruptionReason: asString(previousTreatment.interruptionReason),
    },
    familyHistory: asString(raw.familyHistory),
    psychiatricMedication: asYesNo(raw.psychiatricMedication),
    substanceUse: {
      answer: asYesNo(substanceUse.answer),
      frequency: asString(substanceUse.frequency),
    },
    hospitalization: {
      answer: asYesNo(hospitalization.answer),
      whenAndWhere: asString(hospitalization.whenAndWhere),
    },
    riskMarkers: {
      suicidalIdeation: asBool(riskMarkers.suicidalIdeation),
      suicideAttemptHistory: asBool(riskMarkers.suicideAttemptHistory),
      familyViolenceOrAbuse: asBool(riskMarkers.familyViolenceOrAbuse),
      severePsychosomaticSymptoms: asBool(riskMarkers.severePsychosomaticSymptoms),
      recentGriefOrAcuteCrisis: asBool(riskMarkers.recentGriefOrAcuteCrisis),
    },
    lifeHistory: {
      childhoodAndAdolescence: asString(lifeHistory.childhoodAndAdolescence),
      affectiveLifeAndSexuality: asString(lifeHistory.affectiveLifeAndSexuality),
      routineSleepAndNutrition: asString(lifeHistory.routineSleepAndNutrition),
    },
    work: {
      status: work.status as WorkStatus,
      duration: asString(work.duration),
    },
    clinicalImpressions: {
      transferenceAndCountertransference: asString(
        clinicalImpressions.transferenceAndCountertransference,
      ),
      speechAndPosture: asString(clinicalImpressions.speechAndPosture),
    },
    therapeuticAgreement: {
      frequency: asString(therapeuticAgreement.frequency),
      schedule: asString(therapeuticAgreement.schedule),
      sessionValue: asString(therapeuticAgreement.sessionValue),
      absencePolicyAgreed: asYesNo(therapeuticAgreement.absencePolicyAgreed),
    },
    footer: {
      city: asString(footer.city),
      date: asString(footer.date) || base.footer.date,
    },
  }
}
