import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

/**
 * Copied from the frozen legacy implementation: keep only the flags the
 * browser understands, make sure a global pattern replaces every match when
 * asked, and keep a single match when it is not.
 */
const sanitizeFlags = (raw: string, all: boolean): string => {
  const flags = [...new Set(raw.replace(/[^dgimsuvy]/gu, "").split(""))]
  if (all) {
    if (!flags.includes("g")) flags.push("g")
    return flags.join("")
  }
  return flags.filter((flag) => flag !== "g").join("")
}

const lineCount = (text: string): number =>
  text.length === 0 ? 0 : text.replace(/\r\n?/gu, "\n").split("\n").length

const countRegexMatches = (text: string, pattern: RegExp): number => {
  const matches = pattern.global ? (text.match(pattern)?.length ?? 0) : pattern.test(text) ? 1 : 0
  // A sticky pattern moves `lastIndex` during test; replace must start at 0.
  pattern.lastIndex = 0
  return matches
}

export default defineCompute(meta, {
  compute: (values) => {
    const { text, find, replace, flags, all } = values

    // An empty search is a no-op rather than an error. This is also what the
    // frozen v1 `replace` transform does, so old transform steps keep working.
    if (find.length === 0) {
      return {
        primaryText: text,
        blocks: [
          B.code("text", text),
          B.stats([
            ["Replacements", "0"],
            ["Lines", String(lineCount(text))],
          ]),
        ],
      }
    }

    let output = text
    let replacements = 0

    if (values.mode === "regex") {
      let pattern: RegExp
      try {
        pattern = new RegExp(find, sanitizeFlags(flags, all))
      } catch (cause) {
        const detail = cause instanceof Error ? ` ${cause.message}` : ""
        return {
          primaryText: text,
          blocks: [
            B.notice(
              "error",
              "That regular expression could not be read.",
              `Check the pattern and flags.${detail}`,
            ),
          ],
        }
      }
      const matches = countRegexMatches(text, pattern)
      output = text.replace(pattern, replace)
      replacements = pattern.global ? matches : Math.min(1, matches)
    } else if (all) {
      replacements = text.split(find).length - 1
      output = text.split(find).join(replace)
    } else {
      const index = text.indexOf(find)
      if (index !== -1) {
        replacements = 1
        output = text.slice(0, index) + replace + text.slice(index + find.length)
      }
    }

    return {
      primaryText: output,
      blocks: [
        B.code("text", output),
        B.stats([
          ["Replacements", String(replacements)],
          ["Lines", String(lineCount(output))],
        ]),
      ],
    }
  },
})
