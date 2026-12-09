import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  decimalHours,
  decimalMinutes,
  formatClock,
  formatDuration,
  parseClock,
  parseDuration,
} from "./time.ts"

const fieldFor = (mode: string): string =>
  mode === "between" ? "Elapsed time" : mode === "decimal" ? "Clock time" : "Total time"

export default defineCompute(meta, {
  compute: (values) => {
    try {
      let seconds: number
      let caption: string
      let sourceNote: string

      if (values.mode === "decimal") {
        if (!Number.isFinite(values.decimalHours) || values.decimalHours < 0) {
          throw new Error("Decimal hours must be zero or more.")
        }
        if (values.decimalHours > 1_000_000) throw new Error("Decimal hours are too large.")
        seconds = values.decimalHours * 3600
        caption = `${fmt.number(values.decimalHours, 6)} h`
        sourceNote =
          "Decimal hours are multiplied by 3,600. The result rounds to the nearest whole second."
      } else if (values.mode === "between") {
        const start = parseClock(values.a)
        const end = parseClock(values.end)
        if (end < start) {
          if (!values.overnight) {
            throw new Error(
              "The end time is earlier than the start. Turn on Overnight to cross midnight.",
            )
          }
          seconds = end + 86_400 - start
        } else {
          seconds = end - start
        }
        caption = `${formatClock(start)} → ${formatClock(end)}${values.overnight ? " (overnight)" : ""}`
        sourceNote =
          "Clock times use a 24-hour day. Overnight adds 24 hours when the end is earlier than the start."
      } else {
        const first = parseDuration(values.a)
        const second = parseDuration(values.b)
        seconds = values.operation === "subtract" ? first - second : first + second
        if (Math.abs(seconds) > 1_000_000_000) throw new Error("The total time is too large.")
        caption = `${formatDuration(first)} ${values.operation === "subtract" ? "−" : "+"} ${formatDuration(second)}`
        sourceNote =
          "A duration can be longer than 24 hours or negative. It is not a clock, so it does not wrap at midnight."
      }

      const formatted = formatDuration(seconds)
      return {
        primaryText: formatted,
        blocks: [
          B.metric(fieldFor(values.mode), formatted, { caption }),
          B.stats([
            ["Decimal hours", fmt.number(decimalHours(seconds), 6)],
            ["Decimal minutes", fmt.number(decimalMinutes(seconds), 4)],
            ["Total seconds", fmt.number(seconds, 0)],
            ["Days", fmt.number(seconds / 86_400, 6)],
          ]),
          B.table(
            [{ label: "Form" }, { label: "Value", align: "end" }],
            [
              ["H:MM:SS", formatted],
              ["Decimal hours", fmt.number(decimalHours(seconds), 6)],
              ["Decimal minutes", fmt.number(decimalMinutes(seconds), 4)],
              ["Seconds", fmt.number(seconds, 0)],
            ],
            { title: "The same time in four forms", csvName: "time-forms.csv" },
          ),
          B.notice("info", "Duration, not time of day.", sourceNote),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the times.",
            cause instanceof Error ? cause.message : "The time could not be calculated.",
          ),
        ],
      }
    }
  },
})
