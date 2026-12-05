import { AlertTriangle } from 'lucide-react'
import { formatCylinderAxisWarning } from '@/lib/clinical-documents/validate/validate-cylinder-axis'
import type { CylinderAxisIssue } from '@/lib/clinical-documents/validate/validate-cylinder-axis'

type CylinderAxisValidationAlertProps = {
  issues: CylinderAxisIssue[]
  className?: string
}

export function CylinderAxisValidationAlert({
  issues,
  className = '',
}: CylinderAxisValidationAlertProps) {
  if (!issues.length) return null

  return (
    <p
      role="alert"
      className={`flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 ${className}`}
    >
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
      <span>{formatCylinderAxisWarning(issues)}</span>
    </p>
  )
}
