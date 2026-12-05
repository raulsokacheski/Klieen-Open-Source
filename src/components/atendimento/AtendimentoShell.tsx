'use client'

import { useEnsureFocusedInputVisible } from '@/hooks/useEnsureFocusedInputVisible'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, CheckCircle2, Cloud, CloudOff, Loader2, PauseCircle, StopCircle, Timer } from 'lucide-react'

export type AutosaveUiStatus = 'idle' | 'saving' | 'saved' | 'error'

type AtendimentoShellProps = {
  patientName: string
  serviceName?: string | null
  elapsedLabel: ReactNode
  sessionRunning: boolean
  sessionPaused?: boolean
  sessionPreReady?: boolean
  sessionEnded?: boolean
  autosaveStatus: AutosaveUiStatus
  autosaveAtLabel?: string | null
  onRetryAutosave?: () => void
  onExit: () => void
  onPauseSession?: () => void
  onConcludePreAttendance?: () => void
  onEndSession?: () => void
  pausePending?: boolean
  concludePrePending?: boolean
  children: ReactNode
  /** Quando em view de documento: título + voltar ao launcher */
  docTitle?: string | null
  onBackToLauncher?: () => void
  /** Ações extras ao lado do relógio (ex.: Baixar PDF da ficha) */
  headerActions?: ReactNode
  /** Faixa abaixo do head — desktop/tablet (`md+`); no mobile use `mobileBottomNav`. */
  headerSubnav?: ReactNode
  /** Navbar inferior (mobile) — documentos do atendimento. */
  mobileBottomNav?: ReactNode
  /** Quando muda (ex.: troca ficha → receita), sobe o scroll do conteúdo. */
  scrollResetKey?: string | null
}

export function AtendimentoShell({
  patientName,
  serviceName,
  elapsedLabel,
  sessionRunning,
  sessionPaused = false,
  sessionPreReady = false,
  sessionEnded = false,
  autosaveStatus,
  autosaveAtLabel,
  onRetryAutosave,
  onExit,
  onPauseSession,
  onConcludePreAttendance,
  onEndSession,
  pausePending = false,
  concludePrePending = false,
  children,
  docTitle,
  onBackToLauncher,
  headerActions,
  headerSubnav,
  mobileBottomNav,
  scrollResetKey = null,
}: AtendimentoShellProps) {
  const inDoc = Boolean(docTitle && onBackToLauncher)
  const showEnd = Boolean(onEndSession) && !sessionEnded && !inDoc
  const showPause = Boolean(onPauseSession) && sessionRunning && !sessionEnded && !inDoc
  const showConcludePre =
    Boolean(onConcludePreAttendance) && sessionRunning && !sessionEnded && !inDoc
  const actionPending = pausePending || concludePrePending
  /** No mobile, Encerrar fica sticky no rodapé (Stitch). No desktop, permanece no header. */
  const showMobileEndBar = (showEnd || showPause || showConcludePre) && !mobileBottomNav
  const showDesktopEnd = showEnd
  const showMobileDocNav = Boolean(mobileBottomNav)

  const mainRef = useRef<HTMLElement>(null)
  const [keyboardOpen, setKeyboardOpen] = useState(false)
  const onKeyboardOpenChange = useCallback((open: boolean) => {
    setKeyboardOpen(open)
  }, [])

  useEnsureFocusedInputVisible(mainRef, {
    onKeyboardOpenChange,
    topReservePx: 120,
    closedBottomReservePx: showMobileDocNav || showMobileEndBar ? 96 : 24,
  })

  useEffect(() => {
    if (scrollResetKey == null) return
    const main = mainRef.current
    if (!main) return
    main.scrollTo({ top: 0, behavior: 'auto' })
  }, [scrollResetKey])

  const hideFixedChromeForKeyboard = keyboardOpen

  const backButtonClass =
    'flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary text-on-primary shadow-sm transition-colors hover:bg-primary-container hover:text-on-primary-container'

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <header className="sticky top-0 z-30 shrink-0 border-b border-surface-container-highest bg-surface-container-lowest supports-[padding:max(0px)]:pt-[env(safe-area-inset-top)]">
        {/* —— Mobile —— */}
        <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-2 px-4 py-2.5 md:hidden">
          <div className="flex items-center justify-between gap-2">
            {inDoc ? (
              <button
                type="button"
                onClick={onBackToLauncher}
                className={backButtonClass}
                aria-label="Voltar ao atendimento"
              >
                <ArrowLeft className="h-5 w-5" aria-hidden />
              </button>
            ) : (
              <button
                type="button"
                onClick={onExit}
                className={backButtonClass}
                aria-label="Sair do atendimento"
              >
                <ArrowLeft className="h-5 w-5" aria-hidden />
              </button>
            )}

            <div className="flex min-w-0 items-center gap-1.5">
              {!inDoc ? (
                <SessionBadge
                  running={sessionRunning}
                  paused={sessionPaused}
                  preReady={sessionPreReady}
                  ended={sessionEnded}
                />
              ) : null}
              {inDoc ? <ElapsedPill elapsedLabel={elapsedLabel} compact /> : null}
              <AutosaveChip
                status={autosaveStatus}
                atLabel={autosaveAtLabel}
                onRetry={onRetryAutosave}
                mobileAlwaysShowLabel
              />
            </div>
          </div>

          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-base font-semibold leading-tight text-on-surface">
                {inDoc ? docTitle : patientName}
              </h1>
              {inDoc ? (
                <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                  {patientName}
                </p>
              ) : (
                <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-on-surface-variant">
                  <span className="truncate">{serviceName || 'Consulta'}</span>
                  <span className="opacity-40" aria-hidden>
                    ·
                  </span>
                  <ElapsedPill elapsedLabel={elapsedLabel} compact />
                </p>
              )}
            </div>

            {headerActions ? (
              <div className="flex max-w-[min(52vw,13.5rem)] shrink-0 items-center justify-end overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {headerActions}
              </div>
            ) : null}
          </div>
        </div>

        {/* —— Desktop —— */}
        <div className="mx-auto hidden w-full max-w-[1440px] items-center justify-between gap-6 px-10 py-2 md:flex">
          <div className="flex min-w-0 items-center gap-4">
            {inDoc ? (
              <button
                type="button"
                onClick={onBackToLauncher}
                className={backButtonClass}
                aria-label="Voltar ao atendimento"
              >
                <ArrowLeft className="h-5 w-5" aria-hidden />
              </button>
            ) : (
              <button
                type="button"
                onClick={onExit}
                className={backButtonClass}
                aria-label="Sair do atendimento"
              >
                <ArrowLeft className="h-5 w-5" aria-hidden />
              </button>
            )}
            <div className="min-w-0">
              <h1 className="truncate text-lg font-semibold leading-tight text-on-surface">
                {inDoc ? docTitle : patientName}
              </h1>
              <p className="truncate text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                {inDoc ? patientName : serviceName || 'Consulta'}
              </p>
            </div>
          </div>

          <div className="flex min-w-0 items-center gap-6">
            <ElapsedPill elapsedLabel={elapsedLabel} />

            <div className="flex min-w-0 items-center gap-3">
              {headerActions ? <div className="flex items-center">{headerActions}</div> : null}

              <AutosaveChip
                status={autosaveStatus}
                atLabel={autosaveAtLabel}
                onRetry={onRetryAutosave}
              />

              {!inDoc ? (
                <SessionBadge
                  running={sessionRunning}
                  paused={sessionPaused}
                  preReady={sessionPreReady}
                  ended={sessionEnded}
                />
              ) : null}

              {showConcludePre ? (
                <button
                  type="button"
                  onClick={onConcludePreAttendance}
                  disabled={actionPending}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/10 px-3.5 py-2 text-xs font-semibold uppercase tracking-wide text-primary transition-colors hover:bg-primary/15 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                  {concludePrePending ? 'Concluindo…' : 'Concluir pré'}
                </button>
              ) : null}

              {showPause ? (
                <button
                  type="button"
                  onClick={onPauseSession}
                  disabled={actionPending}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest px-3.5 py-2 text-xs font-semibold uppercase tracking-wide text-on-surface transition-colors hover:bg-surface-container-low disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <PauseCircle className="h-3.5 w-3.5" aria-hidden />
                  {pausePending ? 'Pausando…' : 'Pausar'}
                </button>
              ) : null}

              {showDesktopEnd ? (
                <button
                  type="button"
                  onClick={onEndSession}
                  className="inline-flex cursor-pointer items-center rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold uppercase tracking-wide text-on-primary shadow-sm transition-colors hover:bg-primary-container hover:text-on-primary-container"
                >
                  Encerrar
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {headerSubnav ? (
          <div className="hidden w-full items-center justify-center overflow-x-auto overscroll-x-contain border-t border-surface-container-highest bg-surface-container-lowest px-10 py-2 md:flex [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {headerSubnav}
          </div>
        ) : null}
      </header>

      <main
        ref={mainRef}
        className={`min-h-0 flex-1 overflow-y-auto ${
          hideFixedChromeForKeyboard
            ? 'pb-4 md:pb-[env(safe-area-inset-bottom,0px)]'
            : showMobileEndBar
              ? 'pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:pb-[env(safe-area-inset-bottom,0px)]'
              : showMobileDocNav
                ? 'pb-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:pb-[env(safe-area-inset-bottom,0px)]'
                : 'pb-[env(safe-area-inset-bottom,0px)]'
        }`}
      >
        <div className="mx-auto w-full max-w-[1440px] px-4 py-3 sm:px-10 sm:py-6">{children}</div>
      </main>

      {showMobileDocNav && !hideFixedChromeForKeyboard ? mobileBottomNav : null}

      {showMobileEndBar && !hideFixedChromeForKeyboard ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-outline-variant/40 bg-surface/95 px-4 pt-3 backdrop-blur-md pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden">
          <div className="flex flex-wrap gap-2">
            {showConcludePre ? (
              <button
                type="button"
                onClick={onConcludePreAttendance}
                disabled={actionPending}
                className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-primary/40 bg-primary/10 px-3 py-3.5 text-sm font-bold text-primary transition-colors hover:bg-primary/15 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <CheckCircle2 className="h-5 w-5" aria-hidden />
                {concludePrePending ? 'Concluindo…' : 'Concluir pré'}
              </button>
            ) : null}
            {showPause ? (
              <button
                type="button"
                onClick={onPauseSession}
                disabled={actionPending}
                className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-3 py-3.5 text-sm font-bold text-on-surface transition-colors hover:bg-surface-container-low active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <PauseCircle className="h-5 w-5" aria-hidden />
                {pausePending ? 'Pausando…' : 'Pausar'}
              </button>
            ) : null}
            {showEnd ? (
              <button
                type="button"
                onClick={onEndSession}
                className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-3 py-3.5 text-sm font-bold text-on-primary shadow-md shadow-primary/20 transition-colors hover:bg-primary-container active:scale-[0.99]"
              >
                <StopCircle className="h-5 w-5" aria-hidden />
                Encerrar
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}

function ElapsedPill({
  elapsedLabel,
  compact = false,
}: {
  elapsedLabel: ReactNode
  compact?: boolean
}) {
  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-low text-primary ${
        compact ? 'px-2 py-0.5' : 'px-3 py-1.5'
      }`}
      aria-live="polite"
      aria-atomic="true"
    >
      <Timer className={compact ? 'h-3 w-3' : 'h-4 w-4'} aria-hidden />
      <span
        className={`font-mono font-semibold tabular-nums ${
          compact ? 'text-xs' : 'text-xs tracking-wide'
        }`}
      >
        {elapsedLabel}
      </span>
    </div>
  )
}

function SessionBadge({
  running,
  paused,
  preReady,
  ended,
}: {
  running: boolean
  paused: boolean
  preReady: boolean
  ended: boolean
}) {
  if (ended) {
    return (
      <span className="inline-flex items-center rounded-full bg-surface-container-high px-2.5 py-1 text-[11px] font-semibold text-on-surface-variant">
        Encerrado
      </span>
    )
  }

  if (preReady) {
    return (
      <span className="inline-flex items-center rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
        Pré pronto
      </span>
    )
  }

  if (paused) {
    return (
      <span className="inline-flex items-center rounded-full bg-surface-container-high px-2.5 py-1 text-[11px] font-semibold text-on-surface-variant">
        Pausado
      </span>
    )
  }

  if (running) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-secondary/25 bg-secondary-container/40 px-2.5 py-1 text-[11px] font-semibold text-secondary">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-secondary" aria-hidden />
        Em atendimento
      </span>
    )
  }

  return (
    <span className="inline-flex items-center rounded-full bg-surface-container-high px-2.5 py-1 text-[11px] font-semibold text-on-surface-variant">
      Aguardando
    </span>
  )
}

function AutosaveChip({
  status,
  atLabel,
  onRetry,
  mobileAlwaysShowLabel = false,
}: {
  status: AutosaveUiStatus
  atLabel?: string | null
  onRetry?: () => void
  mobileAlwaysShowLabel?: boolean
}) {
  // Slot estável: idle ocupa espaço invisível para evitar CLS ao passar a saving/saved.
  if (status === 'idle') {
    return (
      <span
        className="inline-flex min-h-[1.75rem] min-w-[4.5rem] items-center px-1.5 py-1 opacity-0"
        aria-hidden
      />
    )
  }

  if (status === 'saving') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[11px] text-on-surface-variant"
        title="Salvando…"
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
        <span className={mobileAlwaysShowLabel ? 'inline' : 'hidden md:inline'}>Salvando…</span>
      </span>
    )
  }

  if (status === 'error') {
    return (
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-1.5 py-1 text-[11px] font-medium text-error hover:bg-error/5"
        title="Falha ao salvar — tocar para tentar de novo"
      >
        <CloudOff className="h-3.5 w-3.5" aria-hidden />
        <span className={mobileAlwaysShowLabel ? 'inline' : 'hidden sm:inline'}>Falha</span>
      </button>
    )
  }

  return (
    <span
      className="inline-flex items-center gap-1 text-[11px] font-medium text-outline"
      title={atLabel ? `Salvo às ${atLabel}` : 'Salvo automaticamente'}
    >
      <Cloud className="h-3.5 w-3.5" aria-hidden />
      {mobileAlwaysShowLabel ? (
        <span>{atLabel ? `Salvo às ${atLabel}` : 'Salvo'}</span>
      ) : (
        <span className="hidden md:inline">{atLabel ? `Salvo às ${atLabel}` : 'Salvo'}</span>
      )}
    </span>
  )
}
