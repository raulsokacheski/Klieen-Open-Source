'use client'

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { ProfileFormState } from '@/lib/actions/business'

export type ProfileAutoSaveStatus = 'idle' | 'saving' | 'saved' | 'error'

export function serializeFormSnapshot(form: HTMLFormElement): string {
  const fd = new FormData(form)
  const entries: [string, string][] = []
  for (const [key, value] of fd.entries()) {
    if (typeof value === 'string') entries.push([key, value])
  }
  entries.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]))
  return JSON.stringify(entries)
}

export function useProfileFormAutoSave({
  formRef,
  save,
  enabled = true,
  debounceMs = 600,
}: {
  formRef: RefObject<HTMLFormElement | null>
  save: () => Promise<ProfileFormState>
  enabled?: boolean
  debounceMs?: number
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

  const runSave = useCallback(async (force = false) => {
    if (!autosaveEnabledRef.current || !enabled) return
    if (saveInFlightRef.current) {
      pendingAfterFlightRef.current = true
      return
    }

    const form = formRef.current
    if (!form) return

    const snapshot = serializeFormSnapshot(form)
    if (!force && lastSnapshotRef.current !== null && snapshot === lastSnapshotRef.current) return

    saveInFlightRef.current = true
    setStatus('saving')
    setErrorMessage(null)

    try {
      const result = await save()
      if (result && 'error' in result) {
        setStatus('error')
        setErrorMessage(result.error)
        return
      }
      lastSnapshotRef.current = snapshot
      setStatus('saved')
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
  }, [enabled, formRef, save])

  const scheduleSave = useCallback(
    (options?: { force?: boolean }) => {
      if (!autosaveEnabledRef.current || !enabled) return
      clearTimers()
      const force = options?.force ?? false
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null
        void runSave(force)
      }, debounceMs)
    },
    [clearTimers, debounceMs, enabled, runSave],
  )

  const forceSave = useCallback(() => {
    scheduleSave({ force: true })
  }, [scheduleSave])

  useEffect(() => {
    const form = formRef.current
    if (!form || !enabled) return

    const initTimer = window.setTimeout(() => {
      lastSnapshotRef.current = serializeFormSnapshot(form)
      autosaveEnabledRef.current = true
    }, 0)

    const onFormChange = () => scheduleSave()
    form.addEventListener('input', onFormChange)
    form.addEventListener('change', onFormChange)

    return () => {
      window.clearTimeout(initTimer)
      form.removeEventListener('input', onFormChange)
      form.removeEventListener('change', onFormChange)
      clearTimers()
      if (savedHideTimerRef.current) {
        window.clearTimeout(savedHideTimerRef.current)
        savedHideTimerRef.current = null
      }
    }
  }, [clearTimers, enabled, formRef, scheduleSave])

  return { status, errorMessage, scheduleSave, forceSave }
}
