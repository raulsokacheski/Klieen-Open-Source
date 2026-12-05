import Link from 'next/link'

type Props = {
  personKind: 'pf' | 'pj'
  id?: string
}

export function TaxIdOwnershipDeclaration({
  personKind,
  id = 'tax_id_ownership_declaration',
}: Props) {
  const docLabel = personKind === 'pj' ? 'CNPJ' : 'CPF'

  return (
    <div className="flex items-start gap-3 rounded-xl border border-outline-variant/30 bg-surface-container-high/40 px-4 py-3">
      <input
        id={id}
        name="tax_id_ownership_declaration"
        type="checkbox"
        value="yes"
        required
        className="mt-0.5 h-5 w-5 min-w-5 shrink-0 rounded-md border-outline-variant text-primary focus:ring-primary cursor-pointer"
      />
      <label htmlFor={id} className="min-w-0 text-sm leading-relaxed text-on-surface-variant cursor-pointer">
        Confirmo que sou titular ou representante autorizado deste estabelecimento e responsável pelo{' '}
        {docLabel} informado. Declaro que os dados são verdadeiros. Se houver dúvida sobre a titularidade,
        o KLIEEN pode pausar o acesso à conta até concluir a verificação. Consulte os{' '}
        <Link href="/termos-de-uso" className="font-medium text-primary hover:underline">
          Termos de Uso
        </Link>
        .
      </label>
    </div>
  )
}
