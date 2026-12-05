'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export const PATIENT_LIST_PAGE_SIZES = [20, 50, 100] as const
export type PatientListPageSize = (typeof PATIENT_LIST_PAGE_SIZES)[number]

const DEFAULT_PAGE_SIZE: PatientListPageSize = 20
/** Delay só de UX — dados já estão em memória. */
const LOAD_MORE_FEEDBACK_MS = 320

/**
 * Janela progressiva sobre uma lista já filtrada no cliente.
 * Dataset completo permanece em memória (busca/filtros intactos);
 * o DOM cresce em lotes via botão "Carregar mais".
 */
export function usePatientsListWindow(totalCount: number, resetKey: string) {
  const [pageSize, setPageSizeState] = useState<PatientListPageSize>(DEFAULT_PAGE_SIZE)
  const [visibleCount, setVisibleCount] = useState<number>(DEFAULT_PAGE_SIZE)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const loadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (loadTimerRef.current) clearTimeout(loadTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (loadTimerRef.current) {
      clearTimeout(loadTimerRef.current)
      loadTimerRef.current = null
    }
    setIsLoadingMore(false)
    setVisibleCount(pageSize)
  }, [resetKey, pageSize])

  useEffect(() => {
    setVisibleCount((current) => {
      if (totalCount <= 0) return pageSize
      return Math.min(Math.max(current, pageSize), totalCount)
    })
  }, [totalCount, pageSize])

  function setPageSize(next: PatientListPageSize) {
    if (loadTimerRef.current) {
      clearTimeout(loadTimerRef.current)
      loadTimerRef.current = null
    }
    setIsLoadingMore(false)
    setPageSizeState(next)
    setVisibleCount(next)
  }

  const loadMore = useCallback(() => {
    if (isLoadingMore || visibleCount >= totalCount) return
    setIsLoadingMore(true)
    loadTimerRef.current = setTimeout(() => {
      loadTimerRef.current = null
      setVisibleCount((current) => Math.min(current + pageSize, totalCount))
      setIsLoadingMore(false)
    }, LOAD_MORE_FEEDBACK_MS)
  }, [isLoadingMore, visibleCount, totalCount, pageSize])

  return {
    pageSize,
    setPageSize,
    visibleCount,
    hasMore: visibleCount < totalCount,
    isLoadingMore,
    loadMore,
  }
}
