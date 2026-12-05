import { CheckCircle2, XCircle } from 'lucide-react'

type Props = {
  personKind: 'pf' | 'pj'
}

const PF_ACCEPT = [
  'Documento com foto legível (RG, CNH ou equivalente)',
  'Nome completo e CPF visíveis, sem reflexo ou sombra',
  'Arquivo PDF, JPG ou PNG nítido — até 8 MB',
  'Documento em seu nome, titular do CPF cadastrado',
]

const PF_REJECT = [
  'Foto escura, borrada, cortada ou com flash estourado',
  'Print de tela, foto de monitor ou documento parcial',
  'Documento de outra pessoa ou desatualizado sem validade',
  'Mesmo arquivo já enviado e recusado, sem correção',
]

const PJ_ACCEPT = [
  'Cartão CNPJ ou Contrato Social completo e legível',
  'Documento com foto do representante + vínculo com o CNPJ',
  'Procuração ou autorização, se você não for o titular',
  'PDF/JPG/PNG nítido com razão social e CNPJ visíveis',
]

const PJ_REJECT = [
  'Comprovante cortado, ilegível ou só com parte do CNPJ',
  'Contrato social sem páginas que identifiquem sócios/representante',
  'Documento de empresa diferente da cadastrada',
  'Reenvio do mesmo arquivo rejeitado anteriormente',
]

function ComparisonColumn({
  title,
  tone,
  items,
}: {
  title: string
  tone: 'accept' | 'reject'
  items: string[]
}) {
  const Icon = tone === 'accept' ? CheckCircle2 : XCircle
  const toneClasses =
    tone === 'accept'
      ? 'border-green-500/25 bg-green-500/5'
      : 'border-error/25 bg-error/5'
  const iconClasses = tone === 'accept' ? 'text-green-600' : 'text-error'

  return (
    <div className={`rounded-2xl border px-4 py-4 ${toneClasses}`}>
      <div className="mb-3 flex items-center gap-2">
        <Icon className={`h-4 w-4 shrink-0 ${iconClasses}`} aria-hidden />
        <h3 className="text-sm font-bold text-on-surface">{title}</h3>
      </div>
      <ul className="space-y-2">
        {items.map((item) => (
          <li key={item} className="flex gap-2 text-sm leading-relaxed text-on-surface-variant">
            <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-current opacity-50" aria-hidden />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function BusinessVerificationDocumentGuide({ personKind }: Props) {
  const acceptItems = personKind === 'pj' ? PJ_ACCEPT : PF_ACCEPT
  const rejectItems = personKind === 'pj' ? PJ_REJECT : PF_REJECT

  return (
    <section className="space-y-3" aria-labelledby="verification-doc-guide-heading">
      <div>
        <h2 id="verification-doc-guide-heading" className="text-sm font-bold text-on-surface">
          Comparativo: o que enviar
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
          Use esta referência para corrigir o envio anterior. Documentos fora desses critérios costumam
          ser recusados novamente.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <ComparisonColumn title="Envie assim" tone="accept" items={acceptItems} />
        <ComparisonColumn title="Evite enviar" tone="reject" items={rejectItems} />
      </div>
    </section>
  )
}
