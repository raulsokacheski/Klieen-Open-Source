'use client'

import type { ReactNode } from 'react'
import { formatLogDateTime } from '@/app/(admin)/admin/integracao/whatsapp/logs/bookingNativeLogLabels'

const BOLD_RE = /\*([^*\n]+)\*/g

function renderWhatsAppFormattedText(text: string): ReactNode[] {
  const nodes: ReactNode[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null
  let key = 0

  BOLD_RE.lastIndex = 0
  while ((match = BOLD_RE.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index))
    }
    nodes.push(
      <strong key={`b-${key++}`} className="font-semibold">
        {match[1]}
      </strong>,
    )
    lastIndex = match.index + match[0].length
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex))
  }

  return nodes.length > 0 ? nodes : [text]
}

type Props = {
  body: string
  sentAt?: string | null
  senderLabel?: string | null
  /** Lista compacta: menos padding e altura limitada. */
  compact?: boolean
}

export function WhatsAppMessagePreview({ body, sentAt, senderLabel, compact = false }: Props) {
  const trimmed = body.trim()
  if (!trimmed) return null

  const timeLabel = sentAt ? formatLogDateTime(sentAt) : null

  return (
    <div
      className={
        compact
          ? 'overflow-hidden rounded-2xl bg-[#E5DDD5] p-2 dark:bg-[#0B141A]'
          : 'rounded-2xl bg-[#E5DDD5] p-3 dark:bg-[#0B141A]'
      }
    >
      {senderLabel ? (
        <p className="mb-1.5 px-1 text-[10px] font-medium text-[#667781] dark:text-[#8696A0]">
          {senderLabel}
        </p>
      ) : null}
      <div className={`flex justify-end ${compact ? 'max-h-32' : ''}`}>
        <div
          className={
            compact
              ? 'max-w-[92%] overflow-hidden rounded-lg rounded-tr-none bg-[#DCF8C6] px-2.5 py-2 shadow-sm dark:bg-[#005C4B]'
              : 'max-w-[88%] rounded-lg rounded-tr-none bg-[#DCF8C6] px-3 py-2.5 shadow-sm dark:bg-[#005C4B]'
          }
        >
          <div
            className={`whitespace-pre-wrap break-words text-[#111B21] dark:text-[#E9EDEF] ${
              compact ? 'line-clamp-6 text-xs leading-relaxed' : 'text-sm leading-relaxed'
            }`}
          >
            {renderWhatsAppFormattedText(trimmed)}
          </div>
          {timeLabel ? (
            <p className="mt-1 text-right text-[10px] text-[#667781] dark:text-[#8696A0]">{timeLabel}</p>
          ) : null}
        </div>
      </div>
    </div>
  )
}
