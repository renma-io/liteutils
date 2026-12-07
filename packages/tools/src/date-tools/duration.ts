/**
 * Duration parsing and formatting for the Duration Calculator.
 *
 * A duration is a fixed count of seconds. Years and calendar months are
 * rejected because their length depends on the calendar, while weeks, days,
 * hours, minutes and seconds are unambiguous. Fractional input is rounded to
 * the nearest whole second when the total is assembled.
 */
import { pad } from "../_shared/date.ts"

const MAX_SECONDS = 100 * 365 * 86_400

const UNIT_SECONDS: Readonly<Record<string, number>> = {
  w: 7 * 86_400,
  week: 7 * 86_400,
  weeks: 7 * 86_400,
  d: 86_400,
  day: 86_400,
  days: 86_400,
  h: 3_600,
  hr: 3_600,
  hrs: 3_600,
  hour: 3_600,
  hours: 3_600,
  m: 60,
  min: 60,
  mins: 60,
  minute: 60,
  minutes: 60,
  s: 1,
  sec: 1,
  secs: 1,
  second: 1,
  seconds: 1,
}

const HUMAN_TOKEN =
  /(\d+(?:\.\d+)?)\s*(weeks?|w|days?|d|hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)/giu

const CLOCK_PATTERN = /^(\d+):([0-5]\d)(?::([0-5]\d))?$/u

const ISO_PATTERN =
  /^P(?:(\d+(?:\.\d+)?)Y)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)W)?(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/iu

const finite = (value: number, label: string): number => {
  if (!Number.isFinite(value)) throw new Error(`${label} is too large to calculate.`)
  return value
}

const parseIso = (text: string, label: string): number => {
  const match = ISO_PATTERN.exec(text)
  if (match === null) {
    throw new Error(`${label} is not a valid ISO 8601 duration; try PT1H30M.`)
  }
  if (match[1] !== undefined || match[2] !== undefined) {
    throw new Error(
      `${label} uses years or calendar months, whose length varies; use weeks, days or hours.`,
    )
  }
  const weeks = match[3] === undefined ? 0 : Number(match[3])
  const days = match[4] === undefined ? 0 : Number(match[4])
  const hours = match[5] === undefined ? 0 : Number(match[5])
  const minutes = match[6] === undefined ? 0 : Number(match[6])
  const seconds = match[7] === undefined ? 0 : Number(match[7])
  if (
    match[3] === undefined &&
    match[4] === undefined &&
    match[5] === undefined &&
    match[6] === undefined &&
    match[7] === undefined
  ) {
    throw new Error(`${label} needs at least one week, day, hour, minute or second value.`)
  }
  return finite(weeks * 604_800 + days * 86_400 + hours * 3_600 + minutes * 60 + seconds, label)
}

const parseClock = (text: string, label: string): number => {
  const match = CLOCK_PATTERN.exec(text)
  if (match === null) {
    throw new Error(
      `${label} is not a valid clock duration; use H:MM or H:MM:SS with minutes and seconds below 60.`,
    )
  }
  const hours = Number(match[1])
  const minutes = Number(match[2])
  const seconds = match[3] === undefined ? 0 : Number(match[3])
  return finite(hours * 3_600 + minutes * 60 + seconds, label)
}

const parseHuman = (text: string, label: string): number => {
  const matches = [...text.matchAll(HUMAN_TOKEN)]
  if (matches.length === 0) {
    throw new Error(`${label} needs a unit, for example 1h 30m, 90m, 2:20:00 or PT1H30M.`)
  }
  let remainder = text
  let total = 0
  for (const match of matches) {
    const amount = Number(match[1])
    const unit = match[2]?.toLowerCase() ?? ""
    const factor = UNIT_SECONDS[unit]
    if (factor === undefined) throw new Error(`${label} uses an unknown unit "${unit}".`)
    total += finite(amount * factor, label)
    remainder = remainder.replace(match[0], " ")
  }
  if (remainder.replace(/[\s+]+/gu, "").length > 0) {
    throw new Error(
      `${label} contains text that is not a duration; use forms such as 1h 30m or 90m.`,
    )
  }
  return total
}

/** Parse one duration field into whole seconds. */
export const parseDuration = (raw: string, label: string): number => {
  const text = raw.trim()
  if (text.length === 0) throw new Error(`${label} is empty.`)
  if (text.startsWith("-")) {
    throw new Error(`${label} cannot be negative; the calculator adds durations together.`)
  }
  const positive = text.startsWith("+") ? text.slice(1).trim() : text
  if (positive.length === 0) throw new Error(`${label} needs a duration after the plus sign.`)
  const seconds =
    positive.startsWith("P") || positive.startsWith("p")
      ? parseIso(positive, label)
      : /^\d+:/u.test(positive)
        ? parseClock(positive, label)
        : parseHuman(positive, label)
  if (seconds > MAX_SECONDS) {
    throw new Error(`${label} is longer than the 100-year calculator limit.`)
  }
  return Math.round(seconds)
}

export const splitDuration = (
  totalSeconds: number,
): {
  readonly days: number
  readonly hours: number
  readonly minutes: number
  readonly seconds: number
} => {
  const safe = Math.max(0, Math.trunc(totalSeconds))
  return {
    days: Math.floor(safe / 86_400),
    hours: Math.floor((safe % 86_400) / 3_600),
    minutes: Math.floor((safe % 3_600) / 60),
    seconds: safe % 60,
  }
}

/** A compact human total with zero units omitted, e.g. "1d 2h" or "1h 30m". */
export const humanDuration = (totalSeconds: number): string => {
  const parts = splitDuration(totalSeconds)
  const pieces: Array<string> = []
  if (parts.days > 0) pieces.push(`${parts.days}d`)
  if (parts.hours > 0) pieces.push(`${parts.hours}h`)
  if (parts.minutes > 0) pieces.push(`${parts.minutes}m`)
  if (parts.seconds > 0) pieces.push(`${parts.seconds}s`)
  return pieces.length === 0 ? "0s" : pieces.join(" ")
}

/** A countdown total that always shows days, hours, minutes and seconds. */
export const countdownDuration = (totalSeconds: number): string => {
  const parts = splitDuration(totalSeconds)
  return `${parts.days}d ${parts.hours}h ${parts.minutes}m ${parts.seconds}s`
}

export const isoDuration = (totalSeconds: number): string => {
  const parts = splitDuration(totalSeconds)
  const date = parts.days > 0 ? `${parts.days}D` : ""
  const time = [
    parts.hours > 0 ? `${parts.hours}H` : "",
    parts.minutes > 0 ? `${parts.minutes}M` : "",
    parts.seconds > 0 ? `${parts.seconds}S` : "",
  ].join("")
  if (date.length === 0 && time.length === 0) return "PT0S"
  return `P${date}${time.length === 0 ? "" : `T${time}`}`
}

export const clockDuration = (totalSeconds: number): string => {
  const safe = Math.max(0, Math.trunc(totalSeconds))
  const hours = Math.floor(safe / 3_600)
  const minutes = Math.floor((safe % 3_600) / 60)
  const seconds = safe % 60
  return `${hours}:${pad(minutes)}:${pad(seconds)}`
}

export const decimalHours = (totalSeconds: number): string =>
  (Math.max(0, totalSeconds) / 3_600).toFixed(4).replace(/\.?0+$/u, "") || "0"

export const decimalMinutes = (totalSeconds: number): string =>
  (Math.max(0, totalSeconds) / 60).toFixed(4).replace(/\.?0+$/u, "") || "0"
