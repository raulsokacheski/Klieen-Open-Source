import { useCallback, useRef, useState } from 'react'

/** Bloqueia reexecução até a Promise resolver (useTransition + async não faz isso). */
export function useAsyncAction() {
  const inFlightRef = useRef(false)
  const [isPending, setIsPending] = useState(false)

  const run = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    if (inFlightRef.current) return undefined
    inFlightRef.current = true
    setIsPending(true)
    try {
      return await fn()
    } finally {
      inFlightRef.current = false
      setIsPending(false)
    }
  }, [])

  return { isPending, run }
}
