import { createClient } from '@/lib/db-client/server'
import { RegisterBusinessForm } from './RegisterBusinessForm'

export default async function RegisterBusinessPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const pb = user?.user_metadata?.pending_business ?? null

  let profilePhone: string | null = null
  if (user) {
    const { data: profile } = await supabase
      .from('user_profiles')
      .select('phone')
      .eq('user_id', user.id)
      .maybeSingle()
    profilePhone = profile?.phone ?? null
  }

  const metaPhone =
    typeof user?.user_metadata?.phone === 'string' ? user.user_metadata.phone : null

  return (
    <RegisterBusinessForm
      isOnboarding={Boolean(user?.user_metadata?.is_business_account)}
      prefill={{
        name: pb?.name ?? null,
        phone: pb?.phone ?? profilePhone ?? metaPhone,
        zip_code: pb?.zip_code ?? null,
        street: pb?.street ?? null,
        number: pb?.number ?? null,
        complement: pb?.complement ?? null,
        neighborhood: pb?.neighborhood ?? null,
        city: pb?.city ?? null,
        state: pb?.state ?? null,
      }}
    />
  )
}
