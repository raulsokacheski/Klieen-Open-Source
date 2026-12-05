import Link from 'next/link'

type Props = {
  searchParams: Promise<{ email?: string }>
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@')
  if (!local || !domain) return email
  const visible = local.slice(0, Math.min(2, local.length))
  return `${visible}•••@${domain}`
}

export default async function RegisterCheckEmailPage({ searchParams }: Props) {
  const params = await searchParams
  const email = (params.email ?? '').trim().toLowerCase()
  const display = email.includes('@') ? maskEmail(email) : null

  return (
    <main className="min-h-[70vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md text-center">
        <p className="text-sm font-semibold tracking-wide text-[#005061] uppercase mb-3">
          Klieen
        </p>
        <h1 className="text-2xl font-bold text-[#191c1f] mb-3">Confirme seu e-mail</h1>
        <p className="text-[15px] text-[#40484f] leading-relaxed mb-2">
          Enviamos um link de confirmação
          {display ? (
            <>
              {' '}
              para <span className="font-medium text-[#191c1f]">{display}</span>
            </>
          ) : null}
          . Abra a mensagem e clique em confirmar para ativar sua conta.
        </p>
        <p className="text-sm text-[#5c6570] leading-relaxed mb-8">
          Não encontrou? Verifique a pasta de spam ou promoções.
        </p>
        <Link
          href="/login"
          className="inline-flex cursor-pointer items-center justify-center rounded-xl bg-[#005061] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#18697d]"
        >
          Ir para o login
        </Link>
      </div>
    </main>
  )
}
