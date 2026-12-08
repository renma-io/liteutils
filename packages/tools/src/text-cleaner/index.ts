import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const cleanPunctuation = (line: string): string =>
  line
    .replace(/[\u2018\u2019\u201A\u201B]/gu, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/gu, '"')
    .replace(/[\u2013\u2014\u2015]/gu, "-")
    .replace(/\u2026/gu, "...")
    .replace(/\u00A0/gu, " ")
    .replace(/[\u200B-\u200D\uFEFF]/gu, "")

const graphemes = (value: string): ReadonlyArray<string> => {
  if (typeof Intl.Segmenter === "function") {
    const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" })
    return Array.from(segmenter.segment(value), (part) => part.segment)
  }
  return Array.from(value)
}

const countLines = (text: string): number =>
  text.length === 0 ? 0 : text.replace(/\r\n?/gu, "\n").split("\n").length

const statsFor = (
  output: string,
  extras: ReadonlyArray<readonly [string, string]>,
): ReturnType<typeof B.stats> =>
  B.stats([
    ["Lines", String(countLines(output))],
    ["Characters", String(graphemes(output).length)],
    ...extras,
  ])

export default defineCompute(meta, {
  compute: (values) => {
    let output: string
    const extras: Array<readonly [string, string]> = []

    switch (values.operation) {
      case "trim": {
        output = values.text.trim()
        const removed = graphemes(values.text).length - graphemes(output).length
        if (removed > 0) extras.push(["Characters trimmed", String(removed)])
        break
      }
      case "trim-lines": {
        const lines = values.text.replace(/\r\n?/gu, "\n").split("\n")
        output = lines.map((line) => line.trim()).join("\n")
        const removed = graphemes(values.text).length - graphemes(output).length
        if (removed > 0) extras.push(["Characters trimmed", String(removed)])
        break
      }
      case "collapse-spaces": {
        output = values.text.replace(/[ \t]+/g, " ")
        const removed = graphemes(values.text).length - graphemes(output).length
        if (removed > 0) extras.push(["Spaces removed", String(removed)])
        break
      }
      case "remove-blank-lines": {
        const lines = values.text.split("\n")
        const kept = lines.filter((line) => line.trim().length > 0)
        output = kept.join("\n")
        const removed = values.text.length === 0 ? 0 : lines.length - kept.length
        if (removed > 0) extras.push(["Blank lines removed", String(removed)])
        break
      }
      default: {
        // Copied from the frozen legacy six-toggle cleaner.
        let lines = values.text.replace(/\r\n?/gu, "\n").split("\n")
        if (values.trim) lines = lines.map((line) => line.trim())
        if (values.punctuation) lines = lines.map(cleanPunctuation)
        if (values.collapseSpaces) lines = lines.map((line) => line.replace(/[ \t]+/gu, " "))
        let blankRemoved = 0
        if (values.removeEmpty) {
          const before = lines.length
          lines = lines.filter((line) => line.length > 0)
          blankRemoved = values.text.length === 0 ? 0 : before - lines.length
        }
        let duplicateRemoved = 0
        if (values.dedupe) {
          const before = lines.length
          lines = [...new Set(lines)]
          duplicateRemoved = before - lines.length
        }
        if (values.sort) lines = [...lines].sort((left, right) => left.localeCompare(right, "en"))
        output = lines.join("\n")
        if (blankRemoved > 0) extras.push(["Blank lines removed", String(blankRemoved)])
        if (duplicateRemoved > 0) {
          extras.push(["Duplicate lines removed", String(duplicateRemoved)])
        }
      }
    }

    return {
      primaryText: output,
      blocks: [B.code("text", output), statsFor(output, extras)],
    }
  },
})
