import { B, defineCompute, type Block } from "@liteutils/toolkit"
import {
  dateOnly,
  daysBetween,
  isoDate,
  pad,
  parseDateParts,
  type DateParts,
} from "../_shared/date.ts"
import {
  countWeekdaysInclusive,
  dayOfYear,
  daysInYear,
  formatOffset,
  isoWeek,
  isoWeekDate,
  localDateOnly,
  localIso,
  localOffsetMinutes,
  localParts,
  localStamp,
  localTimeZone,
  localeStamp,
  parseHolidays,
  parseInstant,
  quarterOf,
  relativePhrase,
  shiftWorkingDays,
  utcIso,
  weekBounds,
  weekdayName,
  weekdayNameForParts,
  weekdayShortForParts,
  weeksInIsoYear,
} from "./calendar.ts"
import {
  clockDuration,
  countdownDuration,
  decimalHours,
  decimalMinutes,
  humanDuration,
  isoDuration,
  parseDuration,
} from "./duration.ts"
import { meta } from "./meta.ts"

const countLabel = (value: number, singular: string, plural = `${singular}s`): string =>
  `${value} ${value === 1 ? singular : plural}`

const noticeTitle = (mode: string): string => {
  switch (mode) {
    case "duration":
      return "Check the durations."
    case "iso":
      return "Check the date and time."
    case "relative":
      return "Check the date and time."
    case "week":
      return "Check the week date."
    case "workdays":
      return "Check the dates and holidays."
    default:
      return "Check the target date and time."
  }
}

const errorResult = (mode: string, cause: unknown): { readonly blocks: ReadonlyArray<Block> } => ({
  blocks: [
    B.notice(
      "error",
      noticeTitle(mode),
      cause instanceof Error ? cause.message : "The date calculation could not be completed.",
    ),
  ],
})

const countdownResult = (
  values: { readonly countdownTarget: string },
  now: Date,
  locale: string,
): { readonly primaryText: string; readonly blocks: ReadonlyArray<Block> } => {
  const target = parseInstant(values.countdownTarget, "The target date and time")
  const difference = target.instant.getTime() - now.getTime()
  const past = difference < 0
  const seconds = Math.floor(Math.abs(difference) / 1_000)
  const value = countdownDuration(seconds)
  const today = localParts(now)
  const targetDay = localParts(target.instant)
  const earlier = dateOnly(today) <= dateOnly(targetDay) ? today : targetDay
  const later = dateOnly(today) <= dateOnly(targetDay) ? targetDay : today
  const working = countWeekdaysInclusive(earlier, later)
  const targetStamp = localStamp(target.instant)
  const metricLabel = past ? "Elapsed" : "Time remaining"
  const offset = target.hasOffset
    ? `Input offset ${formatOffset(target.offsetMinutes)}`
    : `Local ${formatOffset(localOffsetMinutes(target.instant))}`

  return {
    primaryText: value,
    blocks: [
      B.metric(metricLabel, value, {
        caption: `Target ${targetStamp} · ${weekdayName(target.instant, locale)}`,
      }),
      B.stats([
        ["Target", targetStamp],
        ["Weekday", weekdayName(target.instant, locale)],
        ["Working days (Mon–Fri)", `${working} between ${isoDate(earlier)} and ${isoDate(later)}`],
        ["Total hours", `${(seconds / 3_600).toFixed(2)} h`],
        ["Time zone", offset],
      ]),
      B.code("text", `${metricLabel}: ${value}\nTarget: ${targetStamp}`, {
        fileName: "countdown.txt",
      }),
      ...(past
        ? [
            B.notice(
              "info",
              "The target has passed.",
              "The same counter now shows the time elapsed since the target instead.",
            ),
          ]
        : []),
    ],
  }
}

const durationResult = (values: {
  readonly duration1: string
  readonly duration2: string
  readonly duration3: string
}): { readonly primaryText: string; readonly blocks: ReadonlyArray<Block> } => {
  const entries: ReadonlyArray<readonly [string, string]> = [
    ["Duration 1", values.duration1],
    ["Duration 2", values.duration2],
    ["Duration 3", values.duration3],
  ]
  const active = entries.filter(([, raw]) => raw.trim().length > 0)
  if (active.length === 0) {
    return {
      primaryText: "",
      blocks: [
        B.notice(
          "error",
          "Add at least one duration.",
          "Enter forms such as 1h 30m, 90m, 2:20:00 or PT1H30M.",
        ),
      ],
    }
  }

  let total = 0
  for (const [label, raw] of entries) {
    if (raw.trim().length === 0) continue
    total += parseDuration(raw, label)
  }
  const human = humanDuration(total)
  const iso = isoDuration(total)
  const clock = clockDuration(total)
  const hours = decimalHours(total)
  const minutes = decimalMinutes(total)
  const receipt = [
    `Total: ${human}`,
    `ISO 8601: ${iso}`,
    `Clock: ${clock}`,
    `Hours (decimal): ${hours}`,
    `Minutes: ${minutes}`,
    `Seconds: ${total}`,
  ].join("\n")

  return {
    primaryText: human,
    blocks: [
      B.metric("Total", human, {
        caption: `${countLabel(active.length, "duration")} added · ${total.toLocaleString("en-US")} seconds`,
      }),
      B.stats([
        ["ISO 8601", iso],
        ["Clock", clock],
        ["Hours (decimal)", `${hours} h`],
        ["Minutes", `${minutes} min`],
        ["Seconds", `${total.toLocaleString("en-US")}`],
      ]),
      B.code("text", receipt, { fileName: "duration.txt" }),
    ],
  }
}

const isoResult = (
  values: { readonly isoInput: string },
  locale: string,
): { readonly primaryText: string; readonly blocks: ReadonlyArray<Block> } => {
  const parsed = parseInstant(values.isoInput, "The date and time")
  const instant = parsed.instant
  const parts = localParts(instant)
  const week = isoWeek(parts)
  const local = localIso(instant)
  const offset = formatOffset(localOffsetMinutes(instant))
  const ordinal = `${parts.year}-${pad(dayOfYear(parts), 3)}`
  const localeText = localeStamp(instant, locale)
  const seconds = Math.floor(instant.getTime() / 1_000)
  const milliseconds = instant.getTime()
  const rows: ReadonlyArray<readonly [string, string]> = [
    ["ISO 8601 (UTC)", utcIso(instant)],
    ["ISO 8601 (local offset)", local],
    ["Date only", localDateOnly(instant)],
    ["ISO week date", isoWeekDate(parts)],
    ["Ordinal date", ordinal],
    ["RFC 2822 / HTTP", instant.toUTCString()],
    ["Unix seconds", String(seconds)],
    ["Unix milliseconds", String(milliseconds)],
    ["Locale", localeText],
    ["Local zone", `${localTimeZone()} (${offset})`],
  ]
  const receipt = rows.map(([label, value]) => `${label}: ${value}`).join("\n")

  return {
    primaryText: local,
    blocks: [
      B.metric("ISO 8601", local, {
        caption: `Local ${parts.year}-${pad(parts.month)}-${pad(parts.day)} ${pad(instant.getHours())}:${pad(instant.getMinutes())}:${pad(instant.getSeconds())} (${offset})`,
      }),
      B.stats(rows),
      B.code("text", receipt, { fileName: "iso-8601.txt" }),
    ],
  }
}

const relativeResult = (
  values: { readonly relativeInput: string },
  now: Date,
  locale: string,
): { readonly primaryText: string; readonly blocks: ReadonlyArray<Block> } => {
  const target = parseInstant(values.relativeInput, "The relative date and time")
  const difference = target.instant.getTime() - now.getTime()
  const phrase = relativePhrase(difference, locale)
  const absoluteSeconds = Math.floor(Math.abs(difference) / 1_000)
  const exact =
    absoluteSeconds === 0 ? "0s" : `${difference < 0 ? "-" : "+"}${humanDuration(absoluteSeconds)}`
  const direction = difference === 0 ? "Now" : difference < 0 ? "Past" : "Future"

  return {
    primaryText: phrase,
    blocks: [
      B.metric("Relative to now", phrase, {
        caption: `Target ${localStamp(target.instant)} · now ${localStamp(now)}`,
      }),
      B.stats([
        ["Direction", direction],
        ["Exact difference", exact],
        ["Total hours", `${(absoluteSeconds / 3_600).toFixed(2)} h`],
        ["Target (local)", localStamp(target.instant)],
        ["Target (ISO)", localIso(target.instant)],
        ["Target (UTC)", utcIso(target.instant)],
        ["Unix seconds", String(Math.floor(target.instant.getTime() / 1_000))],
      ]),
      B.code("text", phrase, { fileName: "relative-time.txt" }),
    ],
  }
}

const weekResult = (
  values: { readonly weekDate: string },
  locale: string,
): { readonly primaryText: string; readonly blocks: ReadonlyArray<Block> } => {
  const parts = parseDatePartsValue(values.weekDate, "The week date")
  const week = isoWeek(parts)
  const bounds = weekBounds(parts)
  const start = bounds.start
  const end = bounds.end
  const weekDate = isoWeekDate(parts)
  const weekday = weekdayNameForParts(parts, locale)
  const rangeStart = weekdayShortForParts(start, locale)
  const rangeEnd = weekdayShortForParts(end, locale)
  const days = daysInYear(parts.year)
  const receipt = [
    `ISO week: W${pad(week.week)}`,
    `ISO week date: ${weekDate}`,
    `Week year: ${week.weekYear}`,
    `Day of year: ${dayOfYear(parts)} of ${days}`,
    `Week range: ${isoDate(start)} → ${isoDate(end)}`,
    `Weekday: ${weekday}`,
    `Quarter: Q${quarterOf(parts)}`,
  ].join("\n")

  return {
    primaryText: weekDate,
    blocks: [
      B.metric("ISO week", `W${pad(week.week)}`, {
        caption: `${weekday} · ${isoDate(parts)} · week ${week.week} of ${weeksInIsoYear(week.weekYear)}`,
      }),
      B.stats([
        ["ISO week", `W${pad(week.week)}`],
        ["Week year", String(week.weekYear)],
        ["Weekday", weekday],
        ["Day of year", `${dayOfYear(parts)} of ${days}`],
        ["Weeks in ISO year", String(weeksInIsoYear(week.weekYear))],
        ["Quarter", `Q${quarterOf(parts)}`],
        ["Week range", `${isoDate(start)} → ${isoDate(end)} (${rangeStart}–${rangeEnd})`],
      ]),
      B.code("text", receipt, { fileName: "iso-week.txt" }),
    ],
  }
}

const parseDatePartsValue = (raw: string, label: string): DateParts => parseDateParts(raw, label)

const workingDaysResult = (
  values: {
    readonly workStart: string
    readonly workEnd: string
    readonly holidays: string
    readonly addWorkingDays: number
  },
  locale: string,
): { readonly primaryText: string; readonly blocks: ReadonlyArray<Block> } => {
  const start = parseDatePartsValue(values.workStart, "The from date")
  const end = parseDatePartsValue(values.workEnd, "The to date")
  if (!Number.isInteger(values.addWorkingDays)) {
    throw new Error("Add working days must be a whole number.")
  }
  const forward = dateOnly(start) <= dateOnly(end)
  const earlier = forward ? start : end
  const later = forward ? end : start
  const totalDays = daysBetween(dateOnly(earlier), dateOnly(later)) + 1
  const weekdays = countWeekdaysInclusive(earlier, later)
  const weekendDays = totalDays - weekdays
  const holidays = parseHolidays(values.holidays, "The holiday")
  const holidayDates = [...holidays].filter((date) => {
    const parts = parseDatePartsValue(date, "The holiday")
    return dateOnly(parts) >= dateOnly(earlier) && dateOnly(parts) <= dateOnly(later)
  })
  const skipped = holidayDates.filter((date) => {
    const parts = parseDatePartsValue(date, "The holiday")
    const weekday = new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay()
    return weekday !== 0 && weekday !== 6
  }).length
  const working = weekdays - skipped
  const shifted = shiftWorkingDays(earlier, values.addWorkingDays, holidays)
  const shiftedWeekday = weekdayNameForParts(shifted, locale)
  const amount = Math.trunc(values.addWorkingDays)
  const shiftLabel =
    amount === 0
      ? "Starting date"
      : amount > 0
        ? `Add ${countLabel(amount, "working day")}`
        : `Subtract ${countLabel(Math.abs(amount), "working day")}`
  const receipt = [
    `Working days: ${working}`,
    `Calendar days: ${totalDays}`,
    `Weekend days: ${weekendDays}`,
    `Holidays skipped: ${skipped}`,
    `Range: ${isoDate(earlier)} → ${isoDate(later)} (inclusive)`,
    `${shiftLabel}: ${isoDate(shifted)} (${shiftedWeekday})`,
  ].join("\n")

  return {
    primaryText: `${working} working ${working === 1 ? "day" : "days"}`,
    blocks: [
      B.metric("Working days", String(working), {
        caption: `${isoDate(earlier)} → ${isoDate(later)} · both dates included`,
      }),
      B.stats([
        ["Calendar days", countLabel(totalDays, "day")],
        ["Weekend days", countLabel(weekendDays, "day")],
        [
          "Holidays skipped",
          `${skipped}${holidayDates.length === skipped ? "" : ` of ${holidayDates.length} in range`}`,
        ],
        ["Weekdays before holidays", countLabel(weekdays, "day")],
        [shiftLabel, `${isoDate(shifted)} (${shiftedWeekday})`],
      ]),
      B.code("text", receipt, { fileName: "working-days.txt" }),
      ...(forward
        ? []
        : [
            B.notice(
              "info",
              "Dates reversed.",
              "The earlier date is used as the start of the range and for the working-day shift.",
            ),
          ]),
    ],
  }
}

export default defineCompute(meta, {
  compute: (values, ctx) => {
    try {
      switch (values.mode) {
        case "countdown":
          return countdownResult(values, ctx.now, ctx.locale)
        case "duration":
          return durationResult(values)
        case "iso":
          return isoResult(values, ctx.locale)
        case "relative":
          return relativeResult(values, ctx.now, ctx.locale)
        case "week":
          return weekResult(values, ctx.locale)
        case "workdays":
          return workingDaysResult(values, ctx.locale)
        default: {
          const exhaustive: never = values.mode
          return exhaustive
        }
      }
    } catch (cause) {
      return errorResult(values.mode, cause)
    }
  },
})
