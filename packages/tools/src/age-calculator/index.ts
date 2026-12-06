import { B, defineCompute } from "@liteutils/toolkit"
import {
  dateOnly,
  daysBetween,
  daysInMonth,
  differenceParts,
  isoDate,
  nextBirthday,
  parseDateParts,
  todayParts,
} from "../_shared/date.ts"
import { meta } from "./meta.ts"

const countLabel = (value: number, singular: string, plural = `${singular}s`): string =>
  `${value} ${value === 1 ? singular : plural}`

export default defineCompute(meta, {
  compute: (values, ctx) => {
    try {
      const birth = parseDateParts(values.birthDate, "The birth date")
      const asOfText = values.asOf.trim()
      const asOf =
        asOfText.length === 0 || asOfText === "today"
          ? todayParts(ctx.now)
          : parseDateParts(asOfText, "The as-of date")
      if (dateOnly(birth) > dateOnly(asOf)) {
        return {
          blocks: [
            B.notice(
              "error",
              "Check the dates.",
              "The as-of date must be on or after the birth date.",
            ),
          ],
        }
      }

      const age = differenceParts(birth, asOf)
      const next = nextBirthday(birth, asOf)
      const daysUntil = daysBetween(dateOnly(asOf), dateOnly(next))
      const short = `${age.years}y ${age.months}m ${age.day}d`
      const birthday =
        daysUntil === 0
          ? `Today (${isoDate(next)})`
          : `${isoDate(next)} (${countLabel(daysUntil, "day")})`
      const leapNote =
        birth.month === 2 && birth.day === 29 && daysInMonth(next.year, 2) === 28
          ? B.notice(
              "info",
              "Born on 29 February.",
              "Non-leap years use 28 February for the next birthday.",
            )
          : undefined

      return {
        primaryText: short,
        blocks: [
          B.metric("Age", short, {
            caption: `Born ${isoDate(birth)} · as of ${isoDate(asOf)}`,
          }),
          B.stats([
            [
              "Calendar",
              `${countLabel(age.years, "year")}, ${countLabel(age.months, "month")}, ${countLabel(age.day, "day")}`,
            ],
            ["Next birthday", birthday],
            [
              "Total",
              `${countLabel(age.totalDays, "day")} · ${countLabel(Math.floor(age.totalDays / 7), "week")}`,
            ],
          ]),
          ...(leapNote === undefined ? [] : [leapNote]),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the dates.",
            cause instanceof Error ? cause.message : "The age could not be calculated.",
          ),
        ],
      }
    }
  },
})
