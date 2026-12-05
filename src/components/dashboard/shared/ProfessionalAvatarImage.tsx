'use client'

import Image from 'next/image'
import { useState } from 'react'
import { getInitials } from '@/app/(dashboard)/p/dashboard/home/home-format'

type Props = {
  name: string
  avatarUrl: string | null
  size?: number
  className?: string
  fallbackClassName?: string
}

export function ProfessionalAvatarImage({
  name,
  avatarUrl,
  size = 40,
  className = 'h-10 w-10 shrink-0 rounded-full object-cover',
  fallbackClassName = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary',
}: Props) {
  const [failed, setFailed] = useState(false)
  const resolvedUrl = avatarUrl?.trim() ?? ''

  if (!resolvedUrl || failed) {
    return (
      <div className={fallbackClassName} aria-hidden>
        {getInitials(name)}
      </div>
    )
  }

  return (
    <Image
      src={resolvedUrl}
      alt=""
      width={size}
      height={size}
      className={className}
      unoptimized
      onError={() => setFailed(true)}
    />
  )
}
