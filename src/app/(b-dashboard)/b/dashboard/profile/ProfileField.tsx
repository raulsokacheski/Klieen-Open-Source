export function ProfileField({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <div>
      <label className="block text-sm font-medium text-on-surface-variant mb-1.5">
        {label}
        {hint && <span className="text-outline font-normal ml-1">({hint})</span>}
      </label>
      {children}
    </div>
  )
}
