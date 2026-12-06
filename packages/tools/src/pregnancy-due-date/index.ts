import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const DAY_MS = 86_400_000

const isIsoDate = (value: string): boolean => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(value)
  if (match === null) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (year < 1900 || year > 2100) return false
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

const parseIsoDate = (value: string): number | undefined => {
  if (!isIsoDate(value)) return undefined
  const [year = "", month = "", day = ""] = value.split("-")
  return Date.UTC(Number(year), Number(month) - 1, Number(day))
}

const isoDate = (time: number): string => new Date(time).toISOString().slice(0, 10)

const weekday = (time: number): string =>
  new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(new Date(time))

const localIsoDate = (date: Date): string =>
  `${String(date.getFullYear()).padStart(4, "0")}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`

export default defineCompute(meta, {
  compute: (values, ctx) => {
    const raw = values.date.trim() === "today" ? localIsoDate(ctx.now) : values.date.trim()
    const entered = parseIsoDate(raw)
    if (entered === undefined) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the date.",
            "Enter a date as YYYY-MM-DD, for example 2026-01-01, between 1900 and 2100.",
          ),
        ],
      }
    }

    const method = values.method === "conception" ? "conception" : "lmp"
    const lmp = method === "conception" ? entered - 14 * DAY_MS : entered
    const due = lmp + 280 * DAY_MS
    const methodLine =
      method === "conception"
        ? "Conception date + 266 days (estimated LMP + 280 days)"
        : "Naegele rule — LMP + 280 days"
    const dueText = isoDate(due)

    return {
      primaryText: `Due date: ${dueText} (${weekday(due)})`,
      blocks: [
        B.metric("Due date", dueText, {
          caption: `${weekday(due)} · ${
            method === "conception" ? "conception + 266 days" : "LMP + 280 days"
          }`,
        }),
        B.stats([
          ["Method", methodLine],
          [
            method === "conception" ? "Estimated LMP" : "Estimated conception",
            isoDate(method === "conception" ? lmp : lmp + 14 * DAY_MS),
          ],
          ["First trimester", `${isoDate(lmp)} → ${isoDate(lmp + 97 * DAY_MS)}`],
          [
            "Second trimester",
            `${isoDate(lmp + 98 * DAY_MS)} → ${isoDate(lmp + 195 * DAY_MS)}`,
          ],
          ["Third trimester", `${isoDate(lmp + 196 * DAY_MS)} → ${isoDate(due)}`],
          ["Full-term window", `${isoDate(due - 21 * DAY_MS)} → ${isoDate(due + 14 * DAY_MS)}`],
        ]),
        B.notice(
          "info",
          "This is an estimate, not medical advice.",
          "A dating scan or clinician can confirm the due date. The full-term window runs from 37 to 42 weeks.",
        ),
      ],
    }
  },
})
