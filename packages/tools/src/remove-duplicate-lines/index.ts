import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const splitLines = (text: string): ReadonlyArray<string> =>
  text.length === 0 ? [] : text.split(/\r?\n/)

export default defineCompute(meta, {
  compute: (values) => {
    const source = splitLines(values.text)
    const seen = new Set<string>()
    const kept: Array<string> = []
    for (const rawLine of source) {
      const line = values.trim ? rawLine.trim() : rawLine
      const key = values.ignoreCase ? line.toLocaleLowerCase() : line
      if (seen.has(key)) continue
      seen.add(key)
      kept.push(line)
    }
    const output = kept.join("\n")
    return {
      primaryText: output,
      blocks: [
        B.code("text", output),
        B.stats([
          ["Lines kept", String(kept.length)],
          ["Lines removed", String(source.length - kept.length)],
        ]),
      ],
    }
  },
})
