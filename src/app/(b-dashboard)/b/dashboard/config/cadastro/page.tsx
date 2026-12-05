import { FileText } from 'lucide-react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/db-client/server'
import { getBDashboardOwnerBusiness } from '@/lib/secretariado/b-dashboard-page'
import { isImmutableBrazilTaxRegistration } from '@/lib/validation/br-tax-id'
import { BusinessLegalDataSection } from './BusinessLegalDataSection'

export const metadata = { title: 'Config. — Dados cadastrais' }

export default async function BConfigCadastroPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const business = await getBDashboardOwnerBusiness()
  if (!business) redirect('/home/register-business')

  const legalRaw = (business as { legal_person_type?: unknown }).legal_person_type
  const legalPersonInitial =
    legalRaw === 'pf' || legalRaw === 'pj' ? legalRaw : undefined

  const taxIdLocked = isImmutableBrazilTaxRegistration(legalRaw, business.cnpj)

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 sm:gap-8">
      <div className="rounded-3xl border border-outline-variant/50 bg-surface-container-lowest overflow-hidden shadow-[0_8px_20px_rgba(0,80,97,0.07)]">
        <div className="px-4 py-4 sm:px-6 sm:py-5 flex flex-col gap-4 sm:flex-row sm:items-center">
          <span className="flex items-center justify-center w-11 h-11 rounded-2xl bg-tertiary/15 text-tertiary shrink-0 self-start sm:self-auto">
            <FileText className="w-5 h-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-extrabold tracking-widest text-outline uppercase mb-0.5">
              Configurações
            </p>
            <h1 className="text-base sm:text-lg font-extrabold text-on-surface leading-tight">
              Dados cadastrais
            </h1>
            <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
              CPF ou CNPJ e endereço fiscal do negócio. Após o cadastro concluído, o documento fiscal não pode ser
              alterado; você pode atualizar endereço e demais dados de contato nas configurações correspondentes.
            </p>
          </div>
        </div>
      </div>

      <BusinessLegalDataSection
        taxIdLocked={taxIdLocked}
        businessName={business.name}
        initial={{
          legal_person_type: legalPersonInitial,
          cnpj: business.cnpj,
          street: business.street,
          number: business.number,
          complement: business.complement,
          neighborhood: business.neighborhood,
          city: business.city,
          state: business.state,
          zip_code: business.zip_code,
        }}
      />
    </div>
  )
}
