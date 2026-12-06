import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

/** Copied from the frozen studio parser: separators inside functions are kept. */
const splitTopLevel = (value: string, separators: ReadonlySet<string>): ReadonlyArray<string> => {
  const parts: Array<string> = []
  let current = ""
  let depth = 0
  let quote: string | null = null
  for (const character of value) {
    if (quote !== null) {
      current += character
      if (character === quote) quote = null
      continue
    }
    if (character === '"' || character === "'") {
      quote = character
      current += character
      continue
    }
    if (character === "(") depth += 1
    if (character === ")") depth = Math.max(0, depth - 1)
    if (depth === 0 && separators.has(character)) {
      if (current.trim().length > 0) parts.push(current.trim())
      current = ""
      continue
    }
    current += character
  }
  if (current.trim().length > 0) parts.push(current.trim())
  return parts
}

export default defineCompute(meta, {
  compute: (values) => {
    const layers = splitTopLevel(values.text, new Set([",", "\n", ";"])).map((layer) => {
      const clean = layer.replace(/\s+/gu, " ").trim()
      if (clean.toLowerCase() === "none") return clean
      return values.inset && !/\binset\b/iu.test(clean) ? `inset ${clean}` : clean
    })
    if (layers.length === 0) {
      return {
        blocks: [
          B.notice(
            "error",
            "Add at least one box-shadow layer.",
            "Paste a value such as 0 2px 0 #111, or turn the sample back on.",
          ),
        ],
      }
    }

    const shadow = layers.join(", ")
    const primaryText = [
      `${layers.length} layer${layers.length === 1 ? "" : "s"}${values.inset ? " · inset" : ""}`,
      "",
      "CSS",
      `box-shadow: ${shadow};`,
      "",
      "Preview",
      ".shadow-preview {",
      "  width: 180px;",
      "  height: 120px;",
      "  border-radius: 16px;",
      "  background: #F4F0E8;",
      `  box-shadow: ${shadow};`,
      "}",
    ].join("\n")

    return {
      primaryText,
      blocks: [
        B.code("css", `box-shadow: ${shadow};`, { fileName: "shadow.css" }),
        B.stats([
          ["Layers", String(layers.length)],
          ["Inset", values.inset ? "Yes" : "No"],
        ]),
      ],
    }
  },
})
