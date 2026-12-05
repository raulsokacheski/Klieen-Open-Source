'use client'

import { useEffect, useState, useTransition } from 'react'
import {
  getPersonalInfoRegistrationSeed,
  saveModuleData,
  type SchemaModule,
} from '@/lib/actions/prontuario'
import { PERSONAL_INFO_FIELDS } from '@/lib/prontuario/personal-info-fields'
import { mergePersonalInfoFields } from '@/lib/prontuario/personal-info-seed'
import { readModuleInstructions } from '@/lib/prontuario/module-config'
import { buildEnsureProntuarioOptions } from '@/lib/prontuario/patient-context'
import { PersonalInfoForm } from '../PersonalInfoForm'
import { ModuleInstructionsBanner, ProntuarioErrorAlert, ProntuarioSaveBar } from '../prontuario-ui'
import { CpfUnifyBanner } from '../CpfUnifyBanner'
import { getBusinessPatientIdForIdentity } from '@/lib/actions/business-patient'
import { Info, RefreshCw } from 'lucide-react'

export function PersonalInfoModule({
  module,
  schemaId,
  patientPhone,
  patientName,
  initialData,
  businessPatientId: initialBusinessPatientId,
  contactPhoneAvailable,
  readOnly = false,
}: {
  module: SchemaModule
  schemaId: string
  patientPhone: string
  patientName: string
  initialData: Record<string, unknown>
  businessPatientId?: string | null
  contactPhoneAvailable?: boolean
  readOnly?: boolean
}) {
  const patientContext = buildEnsureProntuarioOptions(
    initialBusinessPatientId,
    contactPhoneAvailable,
  )
  const [data, setData] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      PERSONAL_INFO_FIELDS.map((f) => [f.key, (initialData[f.key] as string) ?? '']),
    ),
  )
  const [isSaving, startSave] = useTransition()
  const [isPulling, startPull] = useTransition()
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [businessPatientId, setBusinessPatientId] = useState(initialBusinessPatientId ?? null)
  const [prefilledFromRegistration, setPrefilledFromRegistration] = useState(false)
  const [seedReady, setSeedReady] = useState(false)
  const instructions = readModuleInstructions(module.config)

  useEffect(() => {
    if (businessPatientId) return
    void getBusinessPatientIdForIdentity(patientPhone, patientName).then((id) => {
      if (id) setBusinessPatientId(id)
    })
  }, [businessPatientId, patientPhone, patientName])

  useEffect(() => {
    let cancelled = false

    void getPersonalInfoRegistrationSeed(patientPhone, patientName, businessPatientId).then(
      (seed) => {
        if (cancelled) return
        setData((prev) => {
          const { merged, prefilledKeys } = mergePersonalInfoFields(prev, seed)
          if (prefilledKeys.length > 0) setPrefilledFromRegistration(true)
          return merged
        })
        setSeedReady(true)
      },
    )

    return () => {
      cancelled = true
    }
  }, [patientPhone, patientName, businessPatientId])

  function applyRegistrationSeed(seed: Awaited<ReturnType<typeof getPersonalInfoRegistrationSeed>>) {
    setData((prev) => {
      const { merged, prefilledKeys } = mergePersonalInfoFields(prev, seed)
      if (prefilledKeys.length > 0) setPrefilledFromRegistration(true)
      return merged
    })
  }

  function handlePullFromRegistration() {
    setError(null)
    startPull(async () => {
      const seed = await getPersonalInfoRegistrationSeed(
        patientPhone,
        patientName,
        businessPatientId,
      )
      applyRegistrationSeed(seed)
    })
  }

  function handleSave() {
    const missing = PERSONAL_INFO_FIELDS.find((f) => f.key === 'name' && !data.name?.trim())
    if (missing) {
      setError('Nome completo é obrigatório.')
      return
    }
    setError(null)
    startSave(async () => {
      const res = await saveModuleData(schemaId, module.id, patientPhone, patientName, data, {
        patientContext,
      })
      if ('conflict' in res && res.conflict) {
        setError(
          `CPF já pertence a ${res.existingPatient.canonical_name}. Unifique os cadastros ou revise o CPF.`,
        )
        return
      }
      if ('error' in res && res.error) {
        setError(res.error)
        return
      }
      setSaved(true)
      setPrefilledFromRegistration(false)
      setTimeout(() => setSaved(false), 2000)
    })
  }

  return (
    <div className="space-y-4">
      <ModuleInstructionsBanner text={instructions} />

      {!readOnly && prefilledFromRegistration && seedReady ? (
        <div className="flex flex-col gap-2 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 text-xs leading-relaxed text-on-surface-variant">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
            Dados do cadastro do paciente foram trazidos automaticamente. Revise, edite se necessário e
            salve a ficha.
          </p>
          <button
            type="button"
            disabled={isPulling}
            onClick={handlePullFromRegistration}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 self-start rounded-xl border border-outline-variant/50 px-3 py-1.5 text-xs font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-high/60 sm:self-center"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isPulling ? 'animate-spin' : ''}`} />
            Atualizar do cadastro
          </button>
        </div>
      ) : null}

      {!readOnly ? (
        <CpfUnifyBanner
          cpf={data.cpf ?? ''}
          patientPhone={patientPhone}
          patientName={patientName}
          currentPatientId={businessPatientId}
          onUnified={setBusinessPatientId}
        />
      ) : null}

      <PersonalInfoForm
        data={data}
        onChange={
          readOnly ? undefined : (key, value) => setData((prev) => ({ ...prev, [key]: value }))
        }
        mode={readOnly ? 'preview' : 'edit'}
      />

      {!readOnly ? (
        <>
          {error && <ProntuarioErrorAlert message={error} />}
          <ProntuarioSaveBar
            label="Salvar dados pessoais"
            isSaving={isSaving}
            saved={saved}
            onSave={handleSave}
          />
        </>
      ) : null}
    </div>
  )
}
