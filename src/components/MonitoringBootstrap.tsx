'use client'

import { useEffect } from 'react'

import { initMonitoringClient } from '@/lib/monitoring/client'

export function MonitoringBootstrap() {
  useEffect(() => {
    initMonitoringClient()
  }, [])

  return null
}
