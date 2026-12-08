import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const SPLIT = {
  dot: ". ",
  colon: ": ",
  paren: ") ",
  tab: "\t",
} as const

interface Lines {
  readonly lines: ReadonlyArray<string>
  readonly trailing: boolean
}

const splitText = (text: string): Lines => {
  const normalized = text.replace(/\r\n?/gu, "\n")
  if (normalized.length === 0) return { lines: [], trailing: false }
  const trailing = normalized.endsWith("\n")
  const body = trailing ? normalized.slice(0, -1) : normalized
  return { lines: body.length === 0 ? [""] : body.split("\n"), trailing }
}

export default defineCompute(meta, {
  compute: (values) => {
    const source = splitText(values.text)
    let output: string
    if (values.mode === "reverse") {
      const lines = [...source.lines].reverse()
      output = lines.join("\n") + (source.trailing ? "\n" : "")
    } else {
      const start = Math.trunc(values.start)
      const width = String(start + Math.max(0, source.lines.length - 1)).length
      const separator = SPLIT[values.format]
      output = source.lines
        .map((line, index) => {
          const number = String(start + index)
          const padded = values.pad ? number.padStart(width, "0") : number
          return `${padded}${separator}${line}`
        })
        .join("\n")
      if (source.trailing && source.lines.length > 0) output += "\n"
    }
    const items: Array<readonly [string, string]> = [
      ["Lines", String(source.lines.length)],
      ["Characters", String(output.length)],
    ]
    if (values.mode === "number") {
      items.push(
        ["First number", String(Math.trunc(values.start))],
        ["Last number", String(Math.trunc(values.start) + Math.max(0, source.lines.length - 1))],
      )
    } else {
      items.push(["Final newline", source.trailing ? "Kept" : "None"])
    }
    return {
      primaryText: output,
      blocks: [B.code("text", output), B.stats(items)],
    }
  },
})
