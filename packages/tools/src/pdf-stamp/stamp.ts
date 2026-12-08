export type StampMode = "date" | "bates" | "header-footer"
export type DateFormat = "iso" | "long" | "short"

const pad = (value: number, length: number): string => String(value).padStart(length, "0")

/** A local calendar date, matching the host's date control. */
export const localIsoDate = (date: Date): string =>
  `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1, 2)}-${pad(date.getDate(), 2)}`

export const parseStampDate = (value: string, now: Date): Date | undefined => {
  const trimmed = value.trim()
  if (trimmed.length === 0 || trimmed === "today") return now
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(trimmed)
  if (match === null) return undefined
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? date
    : undefined
}

export const formatStampDate = (date: Date, format: string): string => {
  if (format === "iso") return localIsoDate(date)
  if (format === "short") {
    return new Intl.DateTimeFormat("en-US", {
      year: "2-digit",
      month: "2-digit",
      day: "2-digit",
    }).format(date)
  }
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(date)
}

export const batesLabel = (prefix: string, start: number, digits: number, index: number): string =>
  `${prefix}${pad(Math.max(0, Math.trunc(start)) + index, Math.max(1, Math.min(12, Math.trunc(digits))))}`

export interface TemplateValues {
  readonly page: number
  readonly pages: number
  readonly date: string
  readonly title: string
}

export const templateText = (template: string, values: TemplateValues): string =>
  template
    .replaceAll("{page}", String(values.page))
    .replaceAll("{pages}", String(values.pages))
    .replaceAll("{date}", values.date)
    .replaceAll("{title}", values.title)
