'use client'

import { useMemo } from 'react'
import { User, Stethoscope, Phone, Mail } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useProfessionalFilter } from '@/app/(dashboard)/ProfessionalFilterContext'
import { formatBrazilPhoneInput } from '@/lib/phone/format-brazil-phone-input'
import type { ProfessionalProfileDisplay } from '@/lib/actions/professionals'

type ProfileRow = {
  icon: LucideIcon
  label: string
  description: string
  value: string | null
}

const EMPTY_PROFILE: ProfessionalProfileDisplay = {
  professionalName: '',
  specialty: null,
  internalNotificationPhone: null,
  linkedUserEmail: null,
}

function ProfileValue({ value }: { value: string }) {
  return (
    <p className="text-sm font-medium text-on-surface text-right truncate" title={value}>
      {value}
    </p>
  )
}

function ProfileValueEmpty({ label }: { label: string }) {
  return (
    <p
      className="text-sm text-on-surface-variant/55 italic text-right"
      title={`${label}: não informado`}
    >
      Não informado
    </p>
  )
}

function buildProfileRows(profile: ProfessionalProfileDisplay): ProfileRow[] {
  const phone = profile.internalNotificationPhone
    ? formatBrazilPhoneInput(profile.internalNotificationPhone)
    : null

  return [
    {
      icon: User,
      label: 'Nome de exibição',
      description: 'Nome exibido nos agendamentos e para os pacientes',
      value: profile.professionalName || null,
    },
    {
      icon: Stethoscope,
      label: 'Especialidade',
      description: 'Especialidade ou área de atuação principal',
      value: profile.specialty,
    },
    {
      icon: Phone,
      label: 'Telefone',
      description: 'Telefone para notificações internas (cadastro em Profissionais no painel do negócio)',
      value: phone,
    },
    {
      icon: Mail,
      label: 'E-mail',
      description: 'E-mail da conta vinculada ao painel',
      value: profile.linkedUserEmail,
    },
  ]
}

export function ProfessionalProfilePanel({
  profileByProfessionalId,
}: {
  profileByProfessionalId: Record<string, ProfessionalProfileDisplay>
}) {
  const { selectedProfId, professionals, mounted } = useProfessionalFilter()

  const selectedProf = useMemo(
    () => professionals.find((p) => p.id === selectedProfId) ?? null,
    [professionals, selectedProfId],
  )

  const profile = selectedProfId ? profileByProfessionalId[selectedProfId] : null
  const rows = profile ? buildProfileRows(profile) : buildProfileRows(EMPTY_PROFILE)
  const showProfChip = mounted && professionals.length > 1 && selectedProf
  const hasAnyProfile = Object.keys(profileByProfessionalId).length > 0

  return (
    <div className="rounded-3xl border border-outline-variant/50 bg-surface-container-lowest overflow-hidden shadow-[0_8px_20px_rgba(0,80,97,0.07)]">
      <div className="px-6 py-4 border-b border-outline-variant/30 bg-surface-container-low/50">
        <h2 className="text-sm font-bold text-on-surface">Perfil Profissional</h2>
        <p className="text-xs text-on-surface-variant mt-0.5">Suas informações pessoais e de contato</p>
      </div>

      {!hasAnyProfile ? (
        <div className="px-6 py-4">
          <p className="text-sm text-on-surface-variant">
            Cadastre um profissional no painel do negócio para ver o perfil aqui.
          </p>
        </div>
      ) : (
        <>
          {showProfChip && (
            <div className="px-6 pt-4 pb-1">
              <div className="inline-flex items-center gap-2 px-3 py-2 rounded-2xl bg-primary-fixed/20 border border-primary/20">
                <User className="w-3.5 h-3.5 text-primary shrink-0" />
                <span className="text-xs font-bold text-primary truncate max-w-[200px]">{selectedProf.name}</span>
              </div>
              <p className="text-[11px] text-on-surface-variant mt-2">
                Troque o profissional pelo seletor no topo do painel para ver outro perfil.
              </p>
            </div>
          )}

          <div className="divide-y divide-outline-variant/20">
            {rows.map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between gap-4 px-6 py-4 hover:bg-surface-container-low/40 transition-colors group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-surface-container shrink-0 text-on-surface-variant group-hover:bg-surface-container-high transition-colors">
                    <item.icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-on-surface leading-tight">{item.label}</p>
                    <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">{item.description}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 max-w-[45%]">
                  {!mounted || !selectedProfId ? (
                    <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-surface-container text-outline border border-outline-variant/40 animate-pulse">
                      …
                    </span>
                  ) : item.value ? (
                    <ProfileValue value={item.value} />
                  ) : (
                    <ProfileValueEmpty label={item.label} />
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
