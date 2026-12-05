import { redirect } from 'next/navigation'
import { createClient } from '@/lib/db-client/server'
import { Users } from 'lucide-react'
import { PersonProfilesManager } from './PersonProfilesManager'
import { getUserPersonProfiles } from '@/lib/actions/user-person-profiles'

export const metadata = { title: 'Configurações — Perfil' }

export default async function PerfilPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [{ data: profile }, personProfiles] = await Promise.all([
    supabase.from('user_profiles').select('*').eq('user_id', user.id).single(),
    getUserPersonProfiles(),
  ])

  const selfData = {
    full_name:           profile?.full_name           ?? (user.user_metadata?.full_name as string) ?? '',
    email:               user.email                   ?? '',
    phone:               profile?.phone               ?? '',
    birth_date:          profile?.birth_date           ?? '',
    address_cep:         profile?.address_cep          ?? '',
    address_logradouro:  profile?.address_logradouro   ?? '',
    address_numero:      profile?.address_numero       ?? '',
    address_complemento: profile?.address_complemento ?? '',
    address_bairro:      profile?.address_bairro       ?? '',
    address_cidade:      profile?.address_cidade       ?? '',
    address_estado:      profile?.address_estado       ?? '',
  }

  return (
    <div>
      <div className="mb-4 flex items-center gap-3 rounded-2xl bg-surface-container-lowest px-4 py-4 shadow-ambient dark:bg-surface-container-lowest sm:mb-6 sm:px-6 sm:py-5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-fixed/20 text-primary">
          <Users className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-bold text-on-surface">Perfil</h2>
          <p className="text-xs text-on-surface-variant">Seus dados pessoais e pessoas cadastradas.</p>
        </div>
      </div>

      <PersonProfilesManager selfData={selfData} personProfiles={personProfiles} />
    </div>
  )
}
