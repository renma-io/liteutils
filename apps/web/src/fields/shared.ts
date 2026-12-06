/** Class strings shared by every field control, so the styles stay in step. */
export const fieldShell = "flex flex-col gap-1.5"
export const labelClass = "text-sm font-medium text-ink"
export const hintClass = "m-0 text-xs leading-relaxed text-ink-3"
export const errorClass = "m-0 text-xs font-medium text-bad"
export const inputClass =
  "h-10 w-full rounded-[var(--radius-field)] border border-hairline bg-card px-3 text-sm text-ink outline-none transition-colors placeholder:text-ink-4 focus:border-accent focus:ring-2 focus:ring-accent/25"
export const textareaClass =
  "w-full resize-y rounded-[var(--radius-field)] border border-hairline bg-card px-3 py-2.5 text-sm leading-relaxed text-ink outline-none transition-colors placeholder:text-ink-4 focus:border-accent focus:ring-2 focus:ring-accent/25"
export const triggerClass =
  "flex h-10 w-full items-center justify-between gap-2 rounded-[var(--radius-field)] border border-hairline bg-card px-3 text-left text-sm text-ink outline-none transition-colors focus:border-accent focus:ring-2 focus:ring-accent/25 data-[placeholder]:text-ink-4"
export const svgIconClass = "size-4 shrink-0 text-ink-3"

/** The attributes the gallery and e2e use to find a control and its issues. */
export const fieldAttrs = (type: string, path: string): Readonly<Record<string, string>> => ({
  "data-field-type": type,
  "data-field-path": path,
})
