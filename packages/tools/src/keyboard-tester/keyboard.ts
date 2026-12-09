/** Pure labels and formatting for the keyboard inspector. */

export interface KeyInfo {
  readonly key: string
  readonly code: string
  readonly shift: boolean
  readonly ctrl: boolean
  readonly alt: boolean
  readonly meta: boolean
  readonly repeat: boolean
}

export const HISTORY_LIMIT = 8

export const keyLabel = (key: string): string => {
  if (key === " ") return "Space"
  if (key === "\t") return "Tab"
  if (key === "\n" || key === "\r") return "Enter"
  return key.length === 0 ? "Unidentified" : key
}

export const modifierList = (info: KeyInfo): ReadonlyArray<string> => {
  const items: Array<string> = []
  if (info.ctrl) items.push("Ctrl")
  if (info.alt) items.push("Alt")
  if (info.shift) items.push("Shift")
  if (info.meta) items.push("Meta")
  return items
}

export const shortcutText = (info: KeyInfo): string => {
  const modifiers = modifierList(info)
  return [...modifiers, keyLabel(info.key)].join(" + ")
}

export const summaryText = (info: KeyInfo): string => {
  const parts = [shortcutText(info)]
  if (info.code.length > 0) parts.push(`code ${info.code}`)
  if (info.repeat) parts.push("repeat")
  return parts.join(" · ")
}
