import { ClipboardList } from 'lucide-react'
import type { PatientProntuario } from '@/lib/actions/prontuario'
import { isClinicalSchemaKind } from '@/lib/clinical-documents/types/clinical-schema-config'
import { PersonalInfoModule } from '@/components/prontuario/modules/PersonalInfoModule'

type PatientPersonalInfoSectionProps = {
  prontuarios: PatientProntuario[]
  patientPhone: string
  patientName: string
  businessPatientId: string | null
  contactPhoneAvailable?: boolean
  readOnly: boolean
}

/**
 * "Dados de Cadastro" da ficha customizada (schema modular) não pertence a
 * nenhuma consulta específica, então fica fixo no topo da página, perto do
 * cabeçalho de identidade, fora da lista de consultas.
 */
export function PatientPersonalInfoSection({
  prontuarios,
  patientPhone,
  patientName,
  businessPatientId,
  contactPhoneAvailable,
  readOnly,
}: PatientPersonalInfoSectionProps) {
  const entries = prontuarios
    .filter((p) => !isClinicalSchemaKind(p.schema.schema_kind))
    .map((p) => ({
      prontuario: p,
      personalModule: p.schema.modules.find((m) => m.module_type === 'personal_info'),
    }))
    .filter((e) => e.personalModule)

  if (entries.length === 0) return null

  return (
    <div className="mt-3 space-y-2">
      {entries.map(({ prontuario, personalModule }) => (
        <details
          key={prontuario.schema_id}
          className="group overflow-hidden rounded-md border border-outline-variant/40 bg-surface-container-lowest"
        >
          <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-sm font-semibold text-on-surface marker:content-none hover:bg-surface-container-high/40 [&::-webkit-details-marker]:hidden">
            <ClipboardList className="h-4 w-4 text-primary" />
            {entries.length > 1 ? `Dados de Cadastro · ${prontuario.schema.name}` : 'Dados de Cadastro'}
          </summary>
          <div className="border-t border-outline-variant/25 px-3 py-4">
            <PersonalInfoModule
              module={personalModule!}
              schemaId={prontuario.schema_id}
              patientPhone={patientPhone}
              patientName={patientName}
              initialData={prontuario.moduleData[personalModule!.id] ?? {}}
              businessPatientId={businessPatientId}
              contactPhoneAvailable={contactPhoneAvailable}
              readOnly={readOnly}
            />
          </div>
        </details>
      ))}
    </div>
  )
}
