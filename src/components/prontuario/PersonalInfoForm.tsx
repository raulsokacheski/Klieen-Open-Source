'use client'

import { formatBrazilPhoneInput } from '@/lib/phone/format-brazil-phone-input'
import { PERSONAL_INFO_FIELDS } from '@/lib/prontuario/personal-info-fields'
import { prontuarioInputClass, prontuarioLabelClass } from './prontuario-ui'
import { formatCPF } from '@/lib/validation/br-format'

function applyMask(key: string, value: string): string {
  if (key === 'cpf') return formatCPF(value)
  if (key === 'phone') return formatBrazilPhoneInput(value)
  return value
}

export function PersonalInfoForm({
  data,
  onChange,
  mode = 'edit',
}: {
  data: Record<string, string>
  onChange?: (key: string, value: string) => void
  mode?: 'preview' | 'edit'
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {PERSONAL_INFO_FIELDS.map(f => (
        <div key={f.key}>
          <label className={prontuarioLabelClass}>{f.label}</label>
          {mode === 'preview' ? (
            <div className={`${prontuarioInputClass} pointer-events-none min-h-10 text-on-surface`}>
              {data[f.key]?.trim() ? data[f.key] : '—'}
            </div>
          ) : (
            <input
              type={f.type}
              inputMode={'inputMode' in f ? f.inputMode : undefined}
              value={data[f.key] ?? ''}
              onChange={e => onChange?.(f.key, applyMask(f.key, e.target.value))}
              placeholder={f.placeholder}
              className={prontuarioInputClass}
            />
          )}
        </div>
      ))}
    </div>
  )
}
