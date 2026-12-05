'use client'

import { useState } from 'react'
import { Sparkles } from 'lucide-react'

import { AdminLogAiAnalysisModal, type AiAnalysisDomain } from '@/components/admin/AdminLogAiAnalysisModal'

type Props = {
  domain: AiAnalysisDomain
  filterParams: Record<string, string | undefined>
}

export function AdminLogAiAnalysisButton({ domain, filterParams }: Props) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2.5 text-xs font-semibold text-primary transition hover:bg-primary/15"
      >
        <Sparkles className="h-4 w-4" />
        Verificar com IA
      </button>
      <AdminLogAiAnalysisModal
        open={open}
        onClose={() => setOpen(false)}
        domain={domain}
        filterParams={filterParams}
      />
    </>
  )
}
