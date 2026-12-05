'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { ProfileAutoSaveStatus } from './profileFormAutoSave'

/** Retorno compatível com server actions (`success` pode ser boolean). */
export type AutoSaveResult = { error?: string; success?: boolean }

function defaultSnapshot<T>(values: T) {
  return JSON.stringify(values)
}

export function useDebouncedAutoSave<T>({
  values,
  enabled = true,
  save,
  debounceMs = 600,
  snapshot = defaultSnapshot,
  onSuccess,
}: {
  values: T
  enabled?: boolean
  save: (values: T) => Promise<AutoSaveResult>
  debounceMs?: number
  snapshot?: (values: T) => string
  onSuccess?: (values: T) => void
}) {
  const [status, setStatus] = useState<ProfileAutoSaveStatus>('idle')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const autosaveEnabledRef = useRef(false)
  const lastSnapshotRef = useRef<string | null>(null)
  const saveTimerRef = useRef<number | null>(null)
  const savedHideTimerRef = useRef<number | null>(null)
  const saveInFlightRef = useRef(false)
  const pendingAfterFlightRef = useRef(false)

  const clearTimers = useCallback(() => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
    }
  }, [])

  const runSave = useCallback(async () => {
    if (!autosaveEnabledRef.current || !enabled) return
    if (saveInFlightRef.current) {
      pendingAfterFlightRef.current = true
      return
    }

    const current = snapshot(values)
    if (lastSnapshotRef.current !== null && current === lastSnapshotRef.current) return

    saveInFlightRef.current = true
    setStatus('saving')
    setErrorMessage(null)

    try {
      const result = await save(values)
      if (result.error) {
        setStatus('error')
        setErrorMessage(result.error)
        return
      }
      lastSnapshotRef.current = current
      setStatus('saved')
      onSuccess?.(values)
      if (savedHideTimerRef.current) window.clearTimeout(savedHideTimerRef.current)
      savedHideTimerRef.current = window.setTimeout(() => {
        savedHideTimerRef.current = null
        setStatus('idle')
      }, 2200)
    } finally {
      saveInFlightRef.current = false
      if (pendingAfterFlightRef.current) {
        pendingAfterFlightRef.current = false
        void runSave()
      }
    }
  }, [enabled, onSuccess, save, snapshot, values])

  const scheduleSave = useCallback(() => {
    if (!autosaveEnabledRef.current || !enabled) return
    clearTimers()
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null
      void runSave()
    }, debounceMs)
  }, [clearTimers, debounceMs, enabled, runSave])

  useEffect(() => {
    const initTimer = window.setTimeout(() => {
      lastSnapshotRef.current = snapshot(values)
      autosaveEnabledRef.current = true
    }, 0)

    return () => {
      window.clearTimeout(initTimer)
      clearTimers()
      if (savedHideTimerRef.current) {
        window.clearTimeout(savedHideTimerRef.current)
        savedHideTimerRef.current = null
      }
    }
    // O autosave deve inicializar só uma vez por montagem; reiniciar a cada render
    // cancela o debounce antes do save disparar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clearTimers])

  useEffect(() => {
    if (!autosaveEnabledRef.current) return
    scheduleSave()
  }, [values, enabled, scheduleSave])

  return { status, errorMessage }
}
