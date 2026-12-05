/**
 * Classes compartilhadas da UI de formulários clínicos.
 * Usam tokens do design system (respeitam `.dark`).
 * Não usar em pré-visualizações de impressão (papel permanece branco).
 */

export const clinicalInputClass =
  'w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface outline-none focus:border-primary focus:ring-1 focus:ring-primary/40 disabled:cursor-not-allowed disabled:bg-surface-container-low disabled:text-on-surface-variant'

export const clinicalTextareaClass =
  'min-h-[72px] w-full resize-y rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm leading-relaxed text-on-surface outline-none focus:border-primary focus:ring-1 focus:ring-primary/40 disabled:cursor-not-allowed disabled:bg-surface-container-low disabled:text-on-surface-variant'

export const clinicalCompactInputClass =
  'w-full min-w-0 rounded-lg border border-outline-variant bg-surface-container-lowest px-1.5 py-2 text-center text-sm tabular-nums text-on-surface outline-none'

export const clinicalSectionShellClass =
  'relative min-w-0 w-full scroll-mt-28 overflow-hidden rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-3 shadow-sm before:absolute before:inset-y-0 before:left-0 before:w-1 before:rounded-l-xl sm:p-4 lg:scroll-mt-24'

export const clinicalSectionTitleClass =
  'text-sm font-semibold uppercase tracking-wide text-on-surface'

export const clinicalFieldLabelClass = 'text-xs font-medium text-on-surface-variant'

export const clinicalHintClass = 'text-xs text-on-surface-variant'

export const clinicalChipActiveClass =
  'border-on-surface bg-on-surface text-surface'

export const clinicalChipInactiveClass =
  'border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:border-outline'

export const clinicalMutedPanelClass =
  'border-outline-variant/40 bg-surface-container-low'

export const clinicalSaveFooterClass =
  'mt-4 -mx-4 -mb-4 flex justify-start rounded-b-xl border-t border-outline-variant/40 bg-surface-container-low/80 px-4 py-3'
