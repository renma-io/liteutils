import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { familyName, familyOf, lookupStatuses } from "./statuses.ts"

const toneFor = (code: number): "good" | "warn" | "bad" | "neutral" =>
  code < 300 ? "good" : code < 400 ? "neutral" : code < 500 ? "warn" : "bad"

export default defineCompute(meta, {
  compute: (values) => {
    const results = lookupStatuses(values.query, values.family)
    if (results.length === 0) {
      return {
        blocks: [
          B.notice(
            "error",
            "No status code matches that search.",
            "Try a three-digit code such as 404, a class such as 5xx, or a word from the name such as timeout.",
          ),
        ],
      }
    }
    if (results.length === 1) {
      const entry = results[0]
      if (entry === undefined) {
        return {
          blocks: [B.notice("error", "No status code matches that search.")],
        }
      }
      const family = familyOf(entry.code)
      return {
        primaryText: [
          `${entry.code} ${entry.name}`,
          entry.description,
          `${family} · ${familyName(family)} · ${entry.rfc}`,
        ].join("\n"),
        blocks: [
          B.metric("Status", `${entry.code} ${entry.name}`, {
            caption: `${family} · ${familyName(family)}`,
            tone: toneFor(entry.code),
          }),
          B.stats([
            ["Code", String(entry.code)],
            ["Class", `${family} · ${familyName(family)}`],
            ["Meaning", entry.description],
            ["Defined by", entry.rfc],
          ]),
          B.notice(
            "info",
            "A reference, not a diagnosis.",
            "A status code says what one response meant. Check the response body and the server logs before assuming a cause.",
          ),
        ],
      }
    }
    return {
      primaryText: results
        .map((entry) => `${entry.code} ${entry.name} — ${familyName(familyOf(entry.code))}`)
        .join("\n"),
      blocks: [
        B.metric("Matches", String(results.length), {
          caption: values.family === "any" ? "All HTTP classes" : `${values.family} only`,
        }),
        B.table(
          [
            { label: "Code", align: "end" },
            { label: "Name" },
            { label: "Meaning" },
            { label: "RFC" },
          ],
          results.map((entry) => [String(entry.code), entry.name, entry.description, entry.rfc]),
          { title: "Matching status codes", csvName: "http-status-codes.csv" },
        ),
      ],
    }
  },
})
