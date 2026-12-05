type BetaCodeFieldProps = {
  id?: string
  name?: string
  className?: string
  labelClassName?: string
  required?: boolean
}

const defaultInputClass =
  'w-full min-h-12 bg-[#e6e8ed] border-none rounded-xl px-4 py-3 focus:ring-2 focus:ring-[#005061] transition-all placeholder:text-[#707880]/60 font-mono uppercase tracking-wide'

export function BetaCodeField({
  id = 'beta_code',
  name = 'beta_code',
  className = defaultInputClass,
  labelClassName = 'text-sm font-medium text-[#40484f] px-1',
  required = true,
}: BetaCodeFieldProps) {
  return (
    <div className="space-y-2 min-w-0 sm:col-span-2">
      <label className={labelClassName} htmlFor={id}>
        Código beta {required ? <span className="text-[#93000a]">*</span> : null}
      </label>
      <input
        id={id}
        name={name}
        className={className}
        placeholder="Ex.: BETA2026"
        type="text"
        required={required}
        autoComplete="off"
        spellCheck={false}
      />
      <p className="text-xs text-[#707880] px-1">
        Informe o código que você recebeu para acessar a fase beta do KLIEEN.
      </p>
    </div>
  )
}
