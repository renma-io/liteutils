import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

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

const shuffle = (values: ReadonlyArray<string>, random: () => number): string[] => {
  const shuffled = [...values]
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1))
    const current = shuffled[index]
    const other = shuffled[swap]
    if (current === undefined || other === undefined) continue
    shuffled[index] = other
    shuffled[swap] = current
  }
  return shuffled
}

export default defineCompute(meta, {
  compute: (values, ctx) => {
    const source = splitText(values.text)
    const blank = new Set<number>()
    if (values.keepBlankLines) {
      source.lines.forEach((line, index) => {
        if (line.trim().length === 0) blank.add(index)
      })
    }
    const movable = source.lines.filter((_line, index) => !blank.has(index))
    const shuffled = shuffle(movable, ctx.random)
    let cursor = 0
    const lines = source.lines.map((line, index) => {
      if (blank.has(index)) return line
      const next = shuffled[cursor]
      cursor += 1
      return next ?? line
    })
    const output = lines.join("\n") + (source.trailing && lines.length > 0 ? "\n" : "")
    return {
      primaryText: output,
      blocks: [
        B.code("text", output),
        B.stats([
          ["Lines", String(lines.length)],
          ["Blank lines kept", values.keepBlankLines ? String(blank.size) : "0"],
          ["Shuffled lines", String(movable.length)],
          ["Order", "Fresh shuffle"],
        ]),
      ],
    }
  },
})
