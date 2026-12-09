import { B, defineCompute } from "@liteutils/toolkit"
import {
  addMonthsClamped,
  businessDaysBetween,
  dateOnly,
  daysBetween,
  differenceParts,
  isoDate,
  parseDateParts,
  type DateParts,
} from "../_shared/date.ts"
import { meta } from "./meta.ts"

const countLabel = (value: number, singular: string, plural = `${singular}s`): string =>
  `${value} ${value === 1 ? singular : plural}`

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]

const weekdayOf = (parts: DateParts): string => WEEKDAYS[dateOnly(parts).getUTCDay()] ?? ""

const unitLabel = (unit: string, amount: number): string => {
  const singular =
    unit === "days" ? "day" : unit === "weeks" ? "week" : unit === "months" ? "month" : "year"
  return countLabel(amount, singular)
}

const shiftedDate = (
  start: DateParts,
  amount: number,
  unit: string,
  direction: string,
): DateParts => {
  if (!Number.isInteger(amount) || amount < 0) {
    throw new Error("The amount must be a whole number of zero or more.")
  }
  if (amount > 100_000) throw new Error("The amount is larger than this page accepts.")
  const sign = direction === "subtract" ? -1 : 1
  if (unit === "months") return addMonthsClamped(start, sign * amount)
  if (unit === "years") return addMonthsClamped(start, sign * amount * 12)
  const date = dateOnly(start)
  const days = unit === "weeks" ? amount * 7 : amount
  date.setUTCDate(date.getUTCDate() + sign * days)
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  }
}

const addDaysResult = (values: {
  readonly start: string
  readonly amount: number
  readonly unit: string
  readonly direction: string
}) => {
  const start = parseDateParts(values.start, "The start date")
  const result = shiftedDate(start, values.amount, values.unit, values.direction)
  if (result.year < 1 || result.year > 9999) {
    throw new Error("The resulting year must stay between 0001 and 9999.")
  }
  const moved = daysBetween(dateOnly(start), dateOnly(result))
  const signedMoved = values.direction === "subtract" ? -moved : moved
  const directionLabel = values.direction === "subtract" ? "−" : "+"
  return {
    primaryText: isoDate(result),
    blocks: [
      B.metric("Resulting date", isoDate(result), {
        caption: `${isoDate(start)} ${directionLabel} ${unitLabel(values.unit, values.amount)}`,
      }),
      B.stats([
        ["Weekday", weekdayOf(result)],
        ["Days from start", signedMoved > 0 ? `+${signedMoved}` : String(signedMoved)],
        ["Start weekday", weekdayOf(start)],
      ]),
      ...(values.unit === "months" || values.unit === "years"
        ? [
            B.notice(
              "info",
              "Month ends are clamped.",
              "When the target month is shorter, the date uses its last day instead of rolling into the next month.",
            ),
          ]
        : []),
    ],
  }
}

export default defineCompute(meta, {
  compute: (values) => {
    try {
      if (values.mode === "add") return addDaysResult(values)
      const start = parseDateParts(values.start, "The start date")
      const end = parseDateParts(values.end, "The end date")
      const forward = dateOnly(start) <= dateOnly(end)
      const earlier = forward ? start : end
      const later = forward ? end : start
      const difference = differenceParts(earlier, later)
      const early = dateOnly(earlier)
      const late = dateOnly(later)
      const total = daysBetween(early, late)
      const weeks = Math.floor(total / 7)
      const remainder = total % 7
      const business = businessDaysBetween(early, late)
      const stats: Array<readonly [string, string]> = [
        [
          "Calendar",
          `${countLabel(difference.years, "year")}, ${countLabel(difference.months, "month")}, ${countLabel(difference.day, "day")}`,
        ],
        ["Weeks", `${countLabel(weeks, "week")}, ${countLabel(remainder, "day")}`],
      ]
      if (values.businessDays) stats.push(["Business days", countLabel(business, "day")])

      return {
        primaryText: countLabel(total, "day"),
        blocks: [
          B.metric("Total days", countLabel(total, "day"), {
            caption: `${isoDate(start)} → ${isoDate(end)}${forward ? "" : " (reversed)"}`,
          }),
          B.stats(stats),
          ...(forward
            ? []
            : [
                B.notice(
                  "info",
                  "Dates reversed.",
                  "The earlier date is treated as the start and the later date as the end, so the difference stays positive.",
                ),
              ]),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the dates.",
            cause instanceof Error ? cause.message : "The date difference could not be calculated.",
          ),
        ],
      }
    }
  },
})
