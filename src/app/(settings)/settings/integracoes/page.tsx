import { redirect } from 'next/navigation'

/** Rota legada — integrações de conta não são usadas nesta área. */
export default function IntegracoesPage() {
  redirect('/settings/geral')
}
