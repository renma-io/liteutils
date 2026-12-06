/**
 * Calendar-date helpers shared by the date calculators.
 *
 * These are the frozen legacy algorithms, moved out of the drawer chunk
 * unchanged: every date is built in UTC so local daylight-saving changes never
 * add or remove a day.
 */

export interface DateParts {
  readonly year: number
  readonly month: number
  readonly day: number
}

export const pad = (value: number, width = 2): string => String(value).padStart(width, "0")

export const isoDate = (parts: DateParts): string =>
  `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`

export const dateOnly = (parts: DateParts): Date => {
  const date = new Date(Date.UTC(2000, parts.month - 1, parts.day))
  date.setUTCFullYear(parts.year)
  return date
}

export const daysBetween = (start: Date, end: Date): number =>
  Math.round((end.getTime() - start.getTime()) / 86_400_000)

export const daysInMonth = (year: number, month: number): number =>
  new Date(Date.UTC(year, month, 0)).getUTCDate()

export const parseDateParts = (raw: string, label: string): DateParts => {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/u.exec(raw.trim())
  if (match === null) throw new Error(`${label} must use YYYY-MM-DD.`)
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = dateOnly({ year, month, day })
  if (
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12 ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error(`${label} is not a real calendar date.`)
  }
  return { year, month, day }
}

export const addMonthsClamped = (parts: DateParts, months: number): DateParts => {
  const total = parts.year * 12 + (parts.month - 1) + months
  const year = Math.floor(total / 12)
  const month = (total % 12) + 1
  return { year, month, day: Math.min(parts.day, daysInMonth(year, month)) }
}

export interface DateDifference {
  readonly years: number
  readonly months: number
  readonly day: number
  readonly totalDays: number
}

export const differenceParts = (earlier: DateParts, later: DateParts): DateDifference => {
  let years = later.year - earlier.year
  let cursor = addMonthsClamped(earlier, years * 12)
  if (dateOnly(cursor) > dateOnly(later)) {
    years -= 1
    cursor = addMonthsClamped(earlier, years * 12)
  }
  let months = 0
  while (months < 11) {
    const next = addMonthsClamped(cursor, months + 1)
    if (dateOnly(next) > dateOnly(later)) break
    months += 1
  }
  cursor = addMonthsClamped(cursor, months)
  const totalDays = daysBetween(dateOnly(cursor), dateOnly(later))
  return {
    years,
    months,
    day: totalDays,
    totalDays: daysBetween(dateOnly(earlier), dateOnly(later)),
  }
}

export const businessDaysBetween = (start: Date, end: Date): number => {
  const total = daysBetween(start, end)
  if (total <= 0) return 0
  const fullWeeks = Math.floor(total / 7)
  let count = fullWeeks * 5
  const startDay = start.getUTCDay()
  for (let offset = 1; offset <= total % 7; offset += 1) {
    const weekday = (startDay + offset) % 7
    if (weekday !== 0 && weekday !== 6) count += 1
  }
  return count
}

export const nextBirthday = (birth: DateParts, asOf: DateParts): DateParts => {
  let candidate: DateParts = {
    year: asOf.year,
    month: birth.month,
    day: Math.min(birth.day, daysInMonth(asOf.year, birth.month)),
  }
  if (dateOnly(candidate) < dateOnly(asOf)) {
    candidate = {
      year: asOf.year + 1,
      month: birth.month,
      day: Math.min(birth.day, daysInMonth(asOf.year + 1, birth.month)),
    }
  }
  return candidate
}

export const todayParts = (now: Date): DateParts => ({
  year: now.getFullYear(),
  month: now.getMonth() + 1,
  day: now.getDate(),
})
