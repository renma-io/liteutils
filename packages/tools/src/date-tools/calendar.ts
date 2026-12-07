/**
 * Local-time and calendar helpers for the six date tools.
 *
 * Every instant is interpreted in the browser's local time zone unless the
 * input carries an explicit `Z` or numeric offset. Date-only calendar math uses
 * UTC midnight so daylight-saving changes never add or remove a day. A local
 * wall time that does not exist (the spring-forward gap) is rejected; an
 * ambiguous fall-back time resolves to the earlier occurrence, matching the
 * JavaScript `Date` constructor.
 */
import {
  dateOnly,
  daysBetween,
  daysInMonth,
  isoDate,
  pad,
  parseDateParts,
  type DateParts,
} from "../_shared/date.ts"

export interface WallTime extends DateParts {
  readonly hour: number
  readonly minute: number
  readonly second: number
  readonly millisecond: number
}

export interface ParsedInstant {
  readonly instant: Date
  readonly wall: WallTime
  readonly hasOffset: boolean
  /** Minutes east of UTC encoded on the input; 0 when the input has no offset. */
  readonly offsetMinutes: number
}

export interface IsoWeek {
  readonly weekYear: number
  readonly week: number
  /** ISO weekday: Monday 1 through Sunday 7. */
  readonly weekday: number
}

const DATE_TIME_PATTERN =
  /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[Tt ](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|z|[+-]\d{2}(?::?\d{2})?)?)?$/u

const OFFSET_PATTERN = /^([+-])(\d{2})(?::?(\d{2}))?$/u

const partsOf = (date: Date): DateParts => ({
  year: date.getUTCFullYear(),
  month: date.getUTCMonth() + 1,
  day: date.getUTCDate(),
})

const utcDate = (parts: DateParts): Date => dateOnly(parts)

const localInstantOf = (wall: WallTime): Date => {
  const date = new Date(
    2000,
    wall.month - 1,
    wall.day,
    wall.hour,
    wall.minute,
    wall.second,
    wall.millisecond,
  )
  date.setFullYear(wall.year)
  return date
}

const utcInstantOf = (wall: WallTime, offsetMinutes: number): Date => {
  const date = new Date(0)
  date.setUTCFullYear(wall.year, wall.month - 1, wall.day)
  date.setUTCHours(wall.hour, wall.minute, wall.second, wall.millisecond)
  return new Date(date.getTime() - offsetMinutes * 60_000)
}

const offsetOf = (raw: string, label: string): number => {
  if (raw === "Z" || raw === "z") return 0
  const match = OFFSET_PATTERN.exec(raw)
  if (match === null) throw new Error(`${label} has an invalid UTC offset.`)
  const sign = match[1] === "+" ? 1 : -1
  const hours = Number(match[2])
  const minutes = match[3] === undefined ? 0 : Number(match[3])
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours > 14 ||
    minutes > 59 ||
    (hours === 14 && minutes !== 0)
  ) {
    throw new Error(`${label} has an invalid UTC offset; use a value from -14:00 to +14:00.`)
  }
  return sign * (hours * 60 + minutes)
}

/**
 * Parse a local date or date-time. Accepted forms are `YYYY-MM-DD`,
 * `YYYY-MM-DDTHH:mm`, `YYYY-MM-DDTHH:mm:ss`, an optional fractional second,
 * and an optional `Z` or numeric offset on a date-time. A space may replace
 * the `T`. The offset is not applied to date-only values.
 */
export const parseInstant = (raw: string, label: string): ParsedInstant => {
  const text = raw.trim()
  if (text.length === 0) throw new Error(`${label} is required.`)
  const match = DATE_TIME_PATTERN.exec(text)
  if (match === null) {
    throw new Error(
      `${label} must use YYYY-MM-DD or YYYY-MM-DDTHH:mm, with seconds and an offset optional.`,
    )
  }
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const hasTime = match[4] !== undefined
  const hour = hasTime ? Number(match[4]) : 0
  const minute = hasTime ? Number(match[5]) : 0
  const second = match[6] === undefined ? 0 : Number(match[6])
  const millisecond = match[7] === undefined ? 0 : Number(match[7].padEnd(3, "0"))
  if (!Number.isInteger(year) || year < 1 || year > 9999) {
    throw new Error(`${label} must use a four-digit year from 0001 to 9999.`)
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error(`${label} has an invalid month; use 01 through 12.`)
  }
  if (!Number.isInteger(day) || day < 1 || day > daysInMonth(year, month)) {
    throw new Error(`${label} is not a real calendar date.`)
  }
  if (
    !Number.isInteger(hour) ||
    hour < 0 ||
    hour > 23 ||
    !Number.isInteger(minute) ||
    minute < 0 ||
    minute > 59 ||
    !Number.isInteger(second) ||
    second < 0 ||
    second > 59
  ) {
    throw new Error(`${label} has an invalid time; use 00:00 through 23:59:59.`)
  }
  if (!Number.isInteger(millisecond) || millisecond < 0 || millisecond > 999) {
    throw new Error(`${label} has an invalid fractional second.`)
  }

  const wall: WallTime = { year, month, day, hour, minute, second, millisecond }
  const offsetText = match[8]
  if (offsetText !== undefined) {
    const offsetMinutes = offsetOf(offsetText, label)
    return {
      instant: utcInstantOf(wall, offsetMinutes),
      wall,
      hasOffset: true,
      offsetMinutes,
    }
  }

  const instant = localInstantOf(wall)
  if (
    instant.getFullYear() !== year ||
    instant.getMonth() !== month - 1 ||
    instant.getDate() !== day
  ) {
    throw new Error(`${label} is not a real calendar date.`)
  }
  if (
    instant.getHours() !== hour ||
    instant.getMinutes() !== minute ||
    instant.getSeconds() !== second ||
    instant.getMilliseconds() !== millisecond
  ) {
    throw new Error(
      `${label} does not exist in the local time zone because of a daylight-saving change.`,
    )
  }
  return { instant, wall, hasOffset: false, offsetMinutes: 0 }
}

export const localStamp = (instant: Date): string =>
  `${isoDate({
    year: instant.getFullYear(),
    month: instant.getMonth() + 1,
    day: instant.getDate(),
  })} ${pad(instant.getHours())}:${pad(instant.getMinutes())}:${pad(instant.getSeconds())}`

export const formatOffset = (minutesEastOfUtc: number): string => {
  const sign = minutesEastOfUtc >= 0 ? "+" : "-"
  const absolute = Math.abs(minutesEastOfUtc)
  return `${sign}${pad(Math.floor(absolute / 60))}:${pad(absolute % 60)}`
}

export const localOffsetMinutes = (instant: Date): number => -instant.getTimezoneOffset()

export const localIso = (instant: Date): string => {
  const date = `${instant.getFullYear()}-${pad(instant.getMonth() + 1)}-${pad(instant.getDate())}`
  const time = `${pad(instant.getHours())}:${pad(instant.getMinutes())}:${pad(instant.getSeconds())}`
  const offset = localOffsetMinutes(instant)
  return `${date}T${time}${offset === 0 ? "Z" : formatOffset(offset)}`
}

export const utcIso = (instant: Date): string => instant.toISOString()

export const localDateOnly = (instant: Date): string =>
  `${instant.getFullYear()}-${pad(instant.getMonth() + 1)}-${pad(instant.getDate())}`

export const localParts = (instant: Date): DateParts => ({
  year: instant.getFullYear(),
  month: instant.getMonth() + 1,
  day: instant.getDate(),
})

export const localTimeZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"

const localeFormatter = (
  locale: string,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat => {
  try {
    return new Intl.DateTimeFormat(locale, options)
  } catch {
    return new Intl.DateTimeFormat("en-US", options)
  }
}

export const localeStamp = (instant: Date, locale: string): string =>
  localeFormatter(locale, { dateStyle: "medium", timeStyle: "medium" }).format(instant)

export const weekdayName = (instant: Date, locale: string): string =>
  localeFormatter(locale, { weekday: "long" }).format(instant)

export const weekdayNameForParts = (parts: DateParts, locale: string): string =>
  localeFormatter(locale, { weekday: "long", timeZone: "UTC" }).format(utcDate(parts))

export const weekdayShortForParts = (parts: DateParts, locale: string): string =>
  localeFormatter(locale, { weekday: "short", timeZone: "UTC" }).format(utcDate(parts))

export const dayOfYear = (parts: DateParts): number =>
  daysBetween(utcDate({ year: parts.year, month: 1, day: 1 }), utcDate(parts)) + 1

export const daysInYear = (year: number): number => (daysInMonth(year, 2) === 29 ? 366 : 365)

/** ISO 8601 week date: week 1 is the week containing the first Thursday. */
export const isoWeek = (parts: DateParts): IsoWeek => {
  const date = utcDate(parts)
  const weekday = date.getUTCDay() === 0 ? 7 : date.getUTCDay()
  const thursday = new Date(date.getTime())
  thursday.setUTCDate(date.getUTCDate() + 4 - weekday)
  const weekYear = thursday.getUTCFullYear()
  const yearStart = new Date(0)
  yearStart.setUTCFullYear(weekYear, 0, 1)
  const week = Math.ceil((daysBetween(yearStart, thursday) + 1) / 7)
  return { weekYear, week, weekday }
}

export const isoWeekDate = (parts: DateParts): string => {
  const week = isoWeek(parts)
  return `${week.weekYear}-W${pad(week.week)}-${week.weekday}`
}

export const weeksInIsoYear = (year: number): number => isoWeek({ year, month: 12, day: 28 }).week

export const addCalendarDays = (parts: DateParts, amount: number): DateParts => {
  const date = utcDate(parts)
  date.setUTCDate(date.getUTCDate() + amount)
  return partsOf(date)
}

export const weekBounds = (
  parts: DateParts,
): { readonly start: DateParts; readonly end: DateParts } => {
  const weekday = isoWeek(parts).weekday
  return {
    start: addCalendarDays(parts, -(weekday - 1)),
    end: addCalendarDays(parts, 7 - weekday),
  }
}

export const quarterOf = (parts: DateParts): number => Math.floor((parts.month - 1) / 3) + 1

export const isWeekend = (parts: DateParts): boolean => {
  const weekday = utcDate(parts).getUTCDay()
  return weekday === 0 || weekday === 6
}

/** Weekdays from `start` through `end`, inclusive. Callers order the range. */
export const countWeekdaysInclusive = (start: DateParts, end: DateParts): number => {
  const total = daysBetween(utcDate(start), utcDate(end))
  if (total < 0) return 0
  const days = total + 1
  const fullWeeks = Math.floor(days / 7)
  let count = fullWeeks * 5
  const remainder = days % 7
  const startWeekday = utcDate(start).getUTCDay()
  for (let offset = 0; offset < remainder; offset += 1) {
    const weekday = (startWeekday + offset) % 7
    if (weekday !== 0 && weekday !== 6) count += 1
  }
  return count
}

export const parseHolidays = (raw: string, label: string): ReadonlySet<string> => {
  const dates = new Set<string>()
  for (const token of raw.split(/[\s,;]+/u)) {
    if (token.length === 0) continue
    dates.add(isoDate(parseDateParts(token, `${label} "${token}"`)))
  }
  return dates
}

export const shiftWorkingDays = (
  start: DateParts,
  amount: number,
  holidays: ReadonlySet<string>,
): DateParts => {
  const rounded = Math.trunc(amount)
  if (rounded === 0) return start
  const direction = rounded > 0 ? 1 : -1
  let remaining = Math.abs(rounded)
  let cursor = utcDate(start)
  let guard = 0
  while (remaining > 0) {
    cursor = new Date(cursor.getTime())
    cursor.setUTCDate(cursor.getUTCDate() + direction)
    const parts = partsOf(cursor)
    if (!isWeekend(parts) && !holidays.has(isoDate(parts))) remaining -= 1
    guard += 1
    if (guard > 1_000_000) {
      throw new Error("The working-day shift is too large to calculate.")
    }
  }
  return partsOf(cursor)
}

/**
 * Choose a natural relative unit. Boundaries are deliberately wide enough that
 * rounding cannot produce "in 60 minutes": 59.5 minutes has already become an
 * hour.
 */
export const relativePhrase = (differenceMs: number, locale: string): string => {
  const absoluteSeconds = Math.abs(differenceMs) / 1_000
  let value: number
  let unit: Intl.RelativeTimeFormatUnit
  if (absoluteSeconds < 90) {
    value = Math.round(differenceMs / 1_000)
    unit = "second"
  } else if (absoluteSeconds < 90 * 60) {
    value = Math.round(differenceMs / 60_000)
    unit = "minute"
  } else if (absoluteSeconds < 36 * 3_600) {
    value = Math.round(differenceMs / 3_600_000)
    unit = "hour"
  } else if (absoluteSeconds < 7 * 86_400) {
    value = Math.round(differenceMs / 86_400_000)
    unit = "day"
  } else if (absoluteSeconds < 30 * 86_400) {
    value = Math.round(differenceMs / (7 * 86_400_000))
    unit = "week"
  } else if (absoluteSeconds < 365 * 86_400) {
    value = Math.round(differenceMs / (30 * 86_400_000))
    unit = "month"
  } else {
    value = Math.round(differenceMs / (365 * 86_400_000))
    unit = "year"
  }
  if (Object.is(value, -0)) value = 0
  try {
    return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(value, unit)
  } catch {
    return new Intl.RelativeTimeFormat("en-US", { numeric: "auto" }).format(value, unit)
  }
}
