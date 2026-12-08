import { B, defineCompute, type Block, type ComputeContext } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const MAX_DATE_MS = 8.64e15
const NUMERIC = /^[+-]?\d+(?:\.\d+)?$/u

const trim = (value: number, digits = 3): string => {
  if (!Number.isFinite(value)) return "0"
  const rounded = Number(value.toFixed(digits))
  return Object.is(rounded, -0) ? "0" : String(rounded)
}

const invalid = (title: string, body: string): { readonly blocks: ReadonlyArray<Block> } => ({
  blocks: [B.notice("error", title, body)],
})

interface Parsed {
  readonly ms: number
  readonly kind: "numeric" | "date" | "now"
  readonly detail: string
}

const parseInput = (
  input: string,
  unit: "auto" | "seconds" | "milliseconds",
  now: Date,
): Parsed | string => {
  const text = input.trim()
  if (text.length === 0) return "Type a timestamp, an ISO date or now."
  if (/^now$/iu.test(text)) return { ms: now.getTime(), kind: "now", detail: "This device's clock" }
  if (NUMERIC.test(text)) {
    const value = Number(text)
    if (!Number.isFinite(value)) return "That number is outside the safe range."
    const resolved =
      unit === "milliseconds"
        ? "milliseconds"
        : unit === "seconds"
          ? "seconds"
          : Math.abs(value) >= 1e11
            ? "milliseconds"
            : "seconds"
    const ms = resolved === "milliseconds" ? value : value * 1000
    if (!Number.isFinite(ms) || Math.abs(ms) > MAX_DATE_MS) {
      return "That timestamp is outside the range a JavaScript date can represent."
    }
    return { ms, kind: "numeric", detail: `Read as ${resolved}` }
  }
  const ms = Date.parse(text)
  if (!Number.isFinite(ms)) {
    return "That date could not be read. Use ISO 8601, such as 2026-12-08T12:00:00Z."
  }
  return { ms, kind: "date", detail: "ISO 8601 date" }
}

const localText = (ms: number, zone: "local" | "utc"): string => {
  const date = new Date(ms)
  try {
    return new Intl.DateTimeFormat("en-US", {
      dateStyle: "full",
      timeStyle: "long",
      timeZone: zone === "utc" ? "UTC" : undefined,
    }).format(date)
  } catch {
    return date.toString()
  }
}

const utcReadable = (ms: number): string =>
  new Intl.DateTimeFormat("en-US", {
    dateStyle: "full",
    timeStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(ms))

export default defineCompute(meta, {
  compute: (values, ctx: ComputeContext) => {
    const parsed = parseInput(values.input, values.unit, ctx.now)
    if (typeof parsed === "string") {
      return invalid("Check the timestamp or date.", parsed)
    }
    const date = new Date(parsed.ms)
    if (!Number.isFinite(date.getTime())) {
      return invalid(
        "That date is outside the supported range.",
        "Use a date between the years 1 and 9999.",
      )
    }
    const seconds = parsed.ms / 1000
    const secondsText = trim(seconds, 3)
    const milliseconds = trim(parsed.ms, 3)
    const iso = date.toISOString()
    const weekday = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(
      date,
    )
    const zoneLabel = values.zone === "utc" ? "UTC" : "This device"
    return {
      primaryText: secondsText,
      blocks: [
        B.metric("Unix timestamp", secondsText, {
          caption: `${milliseconds} ms · ${iso} · ${parsed.detail}`,
        }),
        B.stats([
          ["ISO 8601 (UTC)", iso],
          ["UTC", utcReadable(parsed.ms)],
          [zoneLabel, localText(parsed.ms, values.zone)],
          ["Weekday (UTC)", weekday],
          ["Milliseconds", milliseconds],
          ["Seconds", secondsText],
        ]),
        B.table(
          ["Form", "Value"],
          [
            ["Unix seconds", secondsText],
            ["Unix milliseconds", milliseconds],
            ["ISO 8601", iso],
            ["RFC 2822 (UTC)", date.toUTCString()],
            ["Local", localText(parsed.ms, "local")],
            ["UTC", localText(parsed.ms, "utc")],
          ],
          { title: "The same instant in common forms", csvName: "timestamp-conversions.csv" },
        ),
      ],
    }
  },
})
