import type { ClinicalRecordSectionId } from '@/lib/clinical-documents/types/clinical-record'
import type { OphthalmicExamSectionId } from '@/lib/clinical-documents/types/ophthalmic-exam'

export const CLINICAL_SECTION_LABELS: Record<ClinicalRecordSectionId, string> = {
  logo: 'Logo',
  header: 'Cabeçalho',
  patient: 'Paciente',
  anamnesis: 'Anamnese',
  visualAcuity: 'Acuidade visual',
  dnpDp: 'DNP e distância interpupilar (DP)',
  retinoscopy: 'Refração objetiva (retinoscopia / autorefrator)',
  refraction: 'Refração subjetiva (afinamento)',
  iop: 'Pressão intraocular (PIO)',
  ophthalmicExam: 'Exame oftalmológico',
  diagnosis: 'Observação',
  finalRx: 'RX final',
  conduct: 'Conduta',
  footer: 'Rodapé',
}

export const OPHTHALMIC_EXAM_SECTION_LABELS: Record<OphthalmicExamSectionId, string> = {
  ophthalmoscopy: 'Oftalmoscopia',
  biomicroscopy: 'Biomicroscopia',
  pupillaryReflexes: 'Reflexos pupilares',
  ductions: 'Duções',
  kappaHirschberg: 'Kappa / Hirschberg',
  versions: 'Versões',
  stereopsis: 'Estereopsia',
  aca: 'AC/A',
  ishihara: 'Ishihara',
  coverTest: 'Cover test',
  keratometry: 'Ceratometria',
  pccHabitual: 'PCC (habitual)',
}
