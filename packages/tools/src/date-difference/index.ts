import { B, defineCompute } from "@liteutils/toolkit"
import {
  businessDaysBetween,
  dateOnly,
  daysBetween,
  differenceParts,
  isoDate,
  parseDateParts,
} from "../_shared/date.ts"
import { meta } from "./meta.ts"

const countLabel = (value: number, singular: string, plural = `${singular}s`): string =>
  `${value} ${value === 1 ? singular : plural}`

export default defineCompute(meta, {
  compute: (values) => {
    try {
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
