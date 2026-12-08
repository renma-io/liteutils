import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const MAX_MATCHES = 5000

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/giu
const HASHTAG = /(?<![\p{L}\p{N}_])#[\p{L}\p{N}_]+/gu
const MENTION = /(?<![\p{L}\p{N}_])@[\p{L}\p{N}_]+/gu
const NUMBER = /[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?/gu
const PHONE = /\+?\d[\d\s().-]{5,}\d/gu
const URL = /\b(?:https?:\/\/|www\.)[^\s<>"'`]+/giu

type Mode = "emails" | "hashtags" | "mentions" | "numbers" | "phones" | "urls"

const cleanUrl = (value: string): string => value.replace(/[.,;:!?)\]}>]+$/u, "")

const matchesFor = (mode: Mode, text: string, includeMarker: boolean): string[] => {
  switch (mode) {
    case "emails":
      return text.match(EMAIL) ?? []
    case "hashtags": {
      const found = text.match(HASHTAG) ?? []
      return includeMarker ? found : found.map((value) => value.slice(1))
    }
    case "mentions": {
      const found = text.match(MENTION) ?? []
      return includeMarker ? found : found.map((value) => value.slice(1))
    }
    case "numbers":
      return text.match(NUMBER) ?? []
    case "phones":
      return (text.match(PHONE) ?? []).filter((value) => {
        const digits = value.replace(/\D/gu, "")
        return digits.length >= 7 && digits.length <= 15
      })
    default:
      return (text.match(URL) ?? []).map(cleanUrl).filter((value) => value.length > 3)
  }
}

const dedupe = (values: ReadonlyArray<string>): string[] => {
  const seen = new Set<string>()
  const kept: string[] = []
  for (const value of values) {
    if (seen.has(value)) continue
    seen.add(value)
    kept.push(value)
  }
  return kept
}

const labelFor = (mode: Mode): string =>
  mode === "emails"
    ? "email addresses"
    : mode === "hashtags"
      ? "hashtags"
      : mode === "mentions"
        ? "mentions"
        : mode === "numbers"
          ? "numbers"
          : mode === "phones"
            ? "phone numbers"
            : "URLs"

export default defineCompute(meta, {
  compute: (values) => {
    if (values.text.trim().length === 0) {
      return {
        primaryText: "",
        blocks: [
          B.notice(
            "info",
            "Paste some text first",
            `The scanner needs text before it can find ${labelFor(values.mode)}.`,
          ),
        ],
      }
    }
    const found = matchesFor(values.mode, values.text, values.includeMarker)
    const unique = values.unique ? dedupe(found) : found
    const sorted = values.sort
      ? [...unique].sort(new Intl.Collator("en", { numeric: true }).compare)
      : unique
    const shown = sorted.slice(0, MAX_MATCHES)
    const output = shown.join("\n")
    const truncated = sorted.length > shown.length
    return {
      primaryText: output,
      blocks: [
        B.code("text", output),
        B.stats([
          ["Matches", String(found.length)],
          ["Unique", String(unique.length)],
          ["Shown", String(shown.length)],
          ["Characters", String(output.length)],
        ]),
        ...(shown.length === 0
          ? [
              B.notice(
                "info",
                `No ${labelFor(values.mode)} found`,
                "Check the text or try a different extraction page. The scanner only reports values it can recognise.",
              ),
            ]
          : []),
        ...(truncated
          ? [
              B.notice(
                "warn",
                "The list was capped",
                `Only the first ${MAX_MATCHES.toLocaleString("en-US")} results are shown. Split very large input into smaller pieces when you need every value.`,
              ),
            ]
          : []),
      ],
    }
  },
})
