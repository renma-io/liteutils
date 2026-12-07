/**
 * A short, stable id for a control. The kit derives ids from the component
 * path, which repeats the whole page/component hierarchy in every `id` and
 * `for` attribute; field paths are already unique within a page.
 */
export const controlId = (path: string): string => `fld-${path.replace(/[^A-Za-z0-9_-]/g, "-")}`

/** Class strings shared by every field control, so the styles stay in step. */
export const fieldShell = "field-shell"
export const labelClass = "field-label"
export const hintClass = "field-hint"
export const errorClass = "field-error"
export const inputClass = "field-input"
export const textareaClass = "field-textarea"
export const triggerClass = "field-trigger"
export const svgIconClass = "field-icon"

/** The attributes the gallery and e2e use to find a control and its issues. */
export const fieldAttrs = (type: string, path: string): Readonly<Record<string, string>> => ({
  "data-field-type": type,
  "data-field-path": path,
})
