import { notFound, redirect } from 'next/navigation'
import { getLocations } from '@/lib/actions/locations'
import { loadGestaoSecretariadoProfile } from '@/lib/secretariado/gestao-page'
import { redirectLinkedSecretariadoFallback } from '@/lib/dashboard/secretariado-path-guard'
import { GestaoSecretariadoProfileForm } from '../../../GestaoSecretariadoProfileForm'

export const metadata = { title: 'Secretariado — Gestão — KLIEEN' }

type Props = { params: Promise<{ professionalId: string }> }

export default async function GestaoSecretariadoProfilePage({ params }: Props) {
  const { professionalId } = await params
  const profile = await loadGestaoSecretariadoProfile(professionalId)
  if (!profile) {
    return await redirectLinkedSecretariadoFallback()
  }

  const locations = await getLocations()
  const businessLocations = locations
    .filter((loc) => loc.is_active)
    .map((loc) => ({ id: loc.id, name: loc.name, is_main: loc.is_main }))

  return <GestaoSecretariadoProfileForm profile={profile} businessLocations={businessLocations} />
}
