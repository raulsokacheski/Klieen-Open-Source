'use client'

import { useEffect } from 'react'
import { markChangelogSeen } from '@/lib/actions/product-changelog'

export function ChangelogSeenMarker() {
  useEffect(() => {
    void markChangelogSeen()
  }, [])

  return null
}
