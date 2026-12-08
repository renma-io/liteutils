/**
 * Five-field cron parsing and the next-run search used by the helper. It
 * supports *, steps, ranges, lists and the usual month and weekday names. The
 * search is bounded to eight years and never sleeps; a schedule with no future
 * run returns an empty list and the page explains why.
 */

export interface CronSchedule {
  readonly minute: ReadonlySet<number>
  readonly hour: ReadonlySet<number>
  readonly dayOfMonth: ReadonlySet<number>
  readonly month: ReadonlySet<number>
  readonly dayOfWeek: ReadonlySet<number>
  readonly domRestricted: boolean
  readonly dowRestricted: boolean
}

export type CronParseResult =
  | { readonly ok: true; readonly schedule: CronSchedule }
  | { readonly ok: false; readonly message: string }

const MONTHS = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC",
] as const
const DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"] as const

const pad = (value: number): string => String(value).padStart(2, "0")

const named = (raw: string, names: ReadonlyArray<string>, offset: number): number | undefined => {
  const index = names.indexOf(raw.toUpperCase())
  return index === -1 ? undefined : index + offset
}

const parseValue = (
  raw: string,
  min: number,
  max: number,
  names: ReadonlyArray<string> | undefined,
  offset: number,
): number | undefined => {
  const namedValue = names === undefined ? undefined : named(raw, names, offset)
  if (namedValue !== undefined) return namedValue
  if (!/^\d+$/u.test(raw)) return undefined
  const value = Number(raw)
  return Number.isInteger(value) && value >= min && value <= max ? value : undefined
}

const parseField = (
  field: string,
  label: string,
  min: number,
  max: number,
  names?: ReadonlyArray<string>,
  offset = 0,
  wrapSunday = false,
): ReadonlySet<number> | string => {
  const text = field.trim()
  if (text.length === 0) return `The ${label} field is empty.`
  if (text === "*" || text === "?") {
    return new Set(Array.from({ length: max - min + 1 }, (_, index) => min + index))
  }
  const values = new Set<number>()
  for (const part of text.split(",")) {
    const piece = part.trim()
    const stepMatch = /^(.+)\/(\d+)$/u.exec(piece)
    const step = stepMatch === null ? 1 : Number(stepMatch[2])
    const body = stepMatch === null ? piece : (stepMatch[1] ?? "")
    if (!Number.isInteger(step) || step < 1) {
      return `The ${label} field has an invalid step in “${piece}”.`
    }
    let start: number
    let end: number
    if (body === "*" || body === "?") {
      start = min
      end = max
    } else {
      const rangeMatch = /^([^-]+)-([^-]+)$/u.exec(body)
      if (rangeMatch === null) {
        const single = parseValue(body, min, max, names, offset)
        if (single === undefined) {
          return `The ${label} field cannot read “${piece}”.`
        }
        start = single
        end = single
      } else {
        const first = parseValue(rangeMatch[1] ?? "", min, max, names, offset)
        const last = parseValue(rangeMatch[2] ?? "", min, max, names, offset)
        if (first === undefined || last === undefined) {
          return `The ${label} field cannot read “${piece}”.`
        }
        start = first
        end = last
      }
    }
    if (start > end) return `The ${label} range “${piece}” runs backwards.`
    for (let value = start; value <= end; value += step) {
      values.add(wrapSunday && value === 7 ? 0 : value)
    }
  }
  if (values.size === 0) return `The ${label} field has no values.`
  return values
}

export const parseCron = (expression: string): CronParseResult => {
  const parts = expression.trim().split(/\s+/u)
  if (parts.length !== 5) {
    return {
      ok: false,
      message:
        "A cron expression has five fields: minute, hour, day of month, month and day of week.",
    }
  }
  const [minute, hour, dayOfMonth, month, dayOfWeek] = parts
  const parsedMinute = parseField(minute ?? "", "minute", 0, 59)
  if (typeof parsedMinute === "string") return { ok: false, message: parsedMinute }
  const parsedHour = parseField(hour ?? "", "hour", 0, 23)
  if (typeof parsedHour === "string") return { ok: false, message: parsedHour }
  const parsedDayOfMonth = parseField(dayOfMonth ?? "", "day-of-month", 1, 31)
  if (typeof parsedDayOfMonth === "string") return { ok: false, message: parsedDayOfMonth }
  const parsedMonth = parseField(month ?? "", "month", 1, 12, MONTHS, 1)
  if (typeof parsedMonth === "string") return { ok: false, message: parsedMonth }
  const parsedDayOfWeekRaw = parseField(dayOfWeek ?? "", "day-of-week", 0, 7, DAYS, 0, true)
  if (typeof parsedDayOfWeekRaw === "string") return { ok: false, message: parsedDayOfWeekRaw }
  const parsedDayOfWeek = new Set([...parsedDayOfWeekRaw].map((day) => (day === 7 ? 0 : day)))

  return {
    ok: true,
    schedule: {
      minute: parsedMinute,
      hour: parsedHour,
      dayOfMonth: parsedDayOfMonth,
      month: parsedMonth,
      dayOfWeek: parsedDayOfWeek,
      domRestricted: !["*", "?"].includes((dayOfMonth ?? "").trim()),
      dowRestricted: !["*", "?"].includes((dayOfWeek ?? "").trim()),
    },
  }
}

const sorted = (values: ReadonlySet<number>): ReadonlyArray<number> =>
  [...values].sort((left, right) => left - right)

const join = (parts: ReadonlyArray<string>): string => {
  if (parts.length <= 1) return parts[0] ?? ""
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1] ?? ""}`
}

const rangeText = (values: ReadonlyArray<number>, width = 2): string => {
  const ranges: Array<string> = []
  let start = values[0]
  let previous = start
  for (const value of values.slice(1)) {
    if (start === undefined || previous === undefined) break
    if (value === previous + 1) {
      previous = value
      continue
    }
    ranges.push(
      start === previous
        ? String(start).padStart(width, "0")
        : `${String(start).padStart(width, "0")}–${String(previous).padStart(width, "0")}`,
    )
    start = value
    previous = value
  }
  if (start !== undefined && previous !== undefined) {
    ranges.push(
      start === previous
        ? String(start).padStart(width, "0")
        : `${String(start).padStart(width, "0")}–${String(previous).padStart(width, "0")}`,
    )
  }
  return join(ranges)
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const
const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const

const stepOf = (values: ReadonlyArray<number>): number | undefined => {
  if (values.length < 3) return undefined
  const step = (values[1] ?? 0) - (values[0] ?? 0)
  if (step <= 0) return undefined
  return values.every((value, index) => index === 0 || value - (values[index - 1] ?? 0) === step)
    ? step
    : undefined
}

/** A short English sentence for the schedule, used as the first result block. */
export const describeCron = (schedule: CronSchedule): string => {
  const minutes = sorted(schedule.minute)
  const hours = sorted(schedule.hour)
  let time: string
  if (minutes.length === 60 && hours.length === 24) {
    time = "Every minute"
  } else if (minutes.length === 1 && hours.length === 1) {
    time = `At ${pad(hours[0] ?? 0)}:${pad(minutes[0] ?? 0)}`
  } else {
    const minuteStep = stepOf(minutes)
    const minuteText =
      minutes.length === 60
        ? "every minute"
        : minuteStep === undefined
          ? minutes.length === 1
            ? `at minute ${minutes[0]}`
            : `at minutes ${join(minutes.map((value) => String(value)))}`
          : `every ${minuteStep} minutes`
    const hourText =
      hours.length === 24
        ? "every hour"
        : hours.length === 1
          ? `during hour ${pad(hours[0] ?? 0)}`
          : `during hours ${rangeText(hours)}`
    time = `${minuteText.charAt(0).toUpperCase()}${minuteText.slice(1)} ${hourText}`
  }

  const suffixes: Array<string> = []
  const dayOfMonthText =
    schedule.dayOfMonth.size < 31 && schedule.domRestricted
      ? `day${schedule.dayOfMonth.size === 1 ? "" : "s"} ${join(sorted(schedule.dayOfMonth).map(String))}`
      : undefined
  const dayOfWeekText =
    schedule.dayOfWeek.size < 7 && schedule.dowRestricted
      ? schedule.dayOfWeek.size === 5 && [1, 2, 3, 4, 5].every((day) => schedule.dayOfWeek.has(day))
        ? "Monday through Friday"
        : join(sorted(schedule.dayOfWeek).map((day) => WEEKDAY_NAMES[day] ?? String(day)))
      : undefined
  if (dayOfMonthText !== undefined && dayOfWeekText !== undefined) {
    suffixes.push(`on ${dayOfMonthText} or ${dayOfWeekText}`)
  } else if (dayOfMonthText !== undefined) {
    suffixes.push(`on ${dayOfMonthText}`)
  } else if (dayOfWeekText !== undefined) {
    suffixes.push(`on ${dayOfWeekText}`)
  }
  if (schedule.month.size < 12) {
    const names = sorted(schedule.month).map((month) => MONTH_NAMES[month - 1] ?? String(month))
    suffixes.push(`in ${join(names)}`)
  }
  return suffixes.length === 0 ? time : `${time} ${suffixes.join(" ")}`
}

const dayMatches = (schedule: CronSchedule, date: Date, utc: boolean): boolean => {
  const month = (utc ? date.getUTCMonth() : date.getMonth()) + 1
  if (!schedule.month.has(month)) return false
  const dom = schedule.dayOfMonth.has(utc ? date.getUTCDate() : date.getDate())
  const dow = schedule.dayOfWeek.has(utc ? date.getUTCDay() : date.getDay())
  return schedule.domRestricted && schedule.dowRestricted ? dom || dow : dom && dow
}

const MAX_DAYS = 366 * 8

/**
 * Find up to `count` future runs. Times in a local DST gap are skipped because
 * they do not exist on that date.
 */
export const nextRuns = (
  schedule: CronSchedule,
  now: Date,
  timezone: "local" | "utc",
  count: number,
): ReadonlyArray<Date> => {
  const utc = timezone === "utc"
  const start = Math.ceil(now.getTime() / 60_000) * 60_000
  const base = new Date(start)
  if (utc) base.setUTCHours(12, 0, 0, 0)
  else base.setHours(12, 0, 0, 0)
  const minutes = sorted(schedule.minute)
  const hours = sorted(schedule.hour)
  const runs: Array<Date> = []

  for (let offset = 0; offset < MAX_DAYS; offset += 1) {
    const day = new Date(base.getTime())
    if (utc) day.setUTCDate((base.getUTCDate() ?? 1) + offset)
    else day.setDate(base.getDate() + offset)
    if (!dayMatches(schedule, day, utc)) continue
    for (const hour of hours) {
      for (const minute of minutes) {
        const candidate = utc
          ? new Date(
              Date.UTC(
                day.getUTCFullYear(),
                day.getUTCMonth(),
                day.getUTCDate(),
                hour,
                minute,
                0,
                0,
              ),
            )
          : new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute, 0, 0)
        if (candidate.getTime() < start) continue
        if (
          utc
            ? candidate.getUTCHours() !== hour || candidate.getUTCMinutes() !== minute
            : candidate.getHours() !== hour || candidate.getMinutes() !== minute
        ) {
          continue
        }
        runs.push(candidate)
        if (runs.length >= count) return runs
      }
    }
  }
  return runs
}

export const formatRun = (date: Date, timezone: "local" | "utc"): string =>
  new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: timezone === "utc" ? "UTC" : undefined,
  }).format(date)
