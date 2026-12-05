'use client'

import { useMemo, useState } from 'react'
import ClinicalRecordPreview from '@/components/clinical-documents/ClinicalRecordPreview'
import {
  applyClinicalSchemaConfig,
  normalizeClinicalSchemaConfig,
  type ClinicalSchemaConfig,
} from '@/lib/clinical-documents/types/clinical-schema-config'
import {
  createEmptyClinicalRecord,
  type ClinicalRecordPayload,
} from '@/lib/clinical-documents/types/clinical-record'
import type { PaperSize } from '@/lib/clinical-documents/types/prescription'

type Props = {
  config: ClinicalSchemaConfig
  defaultPaperSize: PaperSize
}

function buildPreviewPayload(
  config: ClinicalSchemaConfig,
  paperSize: PaperSize,
): ClinicalRecordPayload {
  const normalized = normalizeClinicalSchemaConfig(config)
  let base = createEmptyClinicalRecord()
  base = applyClinicalSchemaConfig(base, normalized)

  return {
    ...base,
    paperSize,
    header: {
      ...base.header,
      professionalName: 'Optometrista Exemplo',
      professionalTitle: 'Optometrista',
      registration: 'CROO 00000',
      phone: '(11) 99999-9999',
    },
    patient: {
      ...base.patient,
      fullName: 'Paciente Exemplo',
      birthDate: '1990-05-15',
      phone: '(11) 98888-8888',
      occupation: 'Analista',
      cpf: '123.456.789-09',
    },
    anamnesis: {
      ...base.anamnesis,
      lastExamDate: '1y',
      lensesInUse: 'monofocal',
      chiefComplaint: 'Dificuldade para ler de perto.',
      leisometria: 'Sem alterações relevantes.',
      ocularHistory: 'Sem cirurgias.',
      generalHistory: 'Sem comorbidades relevantes.',
    },
    visualAcuity: {
      ...base.visualAcuity,
      optotype: 'snellen_letras',
    },
    exam: {
      ...base.exam,
      iopOd: '14',
      iopOe: '15',
    },
    conclusion: {
      ...base.conclusion,
      diagnosis: 'Presbiopia',
      conduct: 'Prescrição de lentes conforme RX final.',
    },
    footer: {
      ...base.footer,
      city: 'São Paulo',
      date: new Date().toISOString().slice(0, 10),
    },
  }
}

const PREVIEW_FRAME_MAX_W: Record<PaperSize, string> = {
  a4: 'max-w-[210mm]',
  a5: 'max-w-[148mm]',
}

export function ClinicalSchemaConfigPreview({ config, defaultPaperSize }: Props) {
  const [paperSize, setPaperSize] = useState<PaperSize>(defaultPaperSize)

  const previewPayload = useMemo(
    () => buildPreviewPayload(config, paperSize),
    [config, paperSize],
  )

  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">
          Pré-visualização de impressão
        </h2>
        <div
          className="inline-flex rounded-lg border border-outline-variant/40 bg-surface-container-low p-0.5"
          role="group"
          aria-label="Tamanho do papel na pré-visualização"
        >
          {(['a4', 'a5'] as const).map(size => (
            <button
              key={size}
              type="button"
              onClick={() => setPaperSize(size)}
              className={`cursor-pointer rounded-md px-3 py-1 text-xs font-semibold uppercase transition-colors ${
                paperSize === size
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {size}
            </button>
          ))}
        </div>
      </div>

      <div
        className={`mx-auto flex w-full flex-col rounded-xl border border-outline-variant/30 bg-slate-100 p-2 shadow-sm ${PREVIEW_FRAME_MAX_W[paperSize]}`}
      >
        <ClinicalRecordPreview data={previewPayload} embedded />
      </div>
    </div>
  )
}
