export type LocalLiveCounters = {
  active_count: number
  pending_count: number
  open_count: number
  paused_count: number
  max_created: string
  max_started: string
  max_ended: string
  max_checked: string
  max_paused: string
}

/** Uma string estável. Muda quando entra, sai, inicia, encerra ou faz check-in. */
export function formatLocalLiveRevision(row: LocalLiveCounters): string {
  return [
    row.active_count,
    row.pending_count,
    row.open_count,
    row.paused_count,
    row.max_created,
    row.max_started,
    row.max_ended,
    row.max_checked,
    row.max_paused,
  ].join('|')
}
