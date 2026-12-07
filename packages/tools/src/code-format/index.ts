import { B, defineCompute, fmt, type Result, type ValuesOf } from "@liteutils/toolkit"
import { formatCss, minifyCss } from "./css.ts"
import { formatHtml, minifyHtml } from "./html.ts"
import { meta } from "./meta.ts"

type CodeFormatValues = ValuesOf<typeof meta.fields>

const failure = (message: string): Result => ({
  blocks: [B.notice("error", "Paste some source first.", message)],
  primaryText: message,
})

const format = (values: CodeFormatValues): Result => {
  if (values.text.trim().length === 0) return failure("The input pane is empty.")
  const indent = values.indent === "4" ? 4 : 2
  const output =
    values.language === "css" ? formatCss(values.text, indent) : formatHtml(values.text, indent)
  const extension = values.language === "css" ? "css" : "html"
  const inputBytes = new TextEncoder().encode(values.text).length
  const outputBytes = new TextEncoder().encode(output).length
  return {
    primaryText: output,
    blocks: [
      B.code(values.language, output, { fileName: `formatted.${extension}` }),
      B.stats([
        ["Language", values.language.toUpperCase()],
        ["Input", fmt.bytes(inputBytes)],
        ["Output", fmt.bytes(outputBytes)],
        ["Lines", String(output.split("\n").length)],
      ]),
    ],
  }
}

const minify = (values: CodeFormatValues): Result => {
  if (values.text.trim().length === 0) return failure("The input pane is empty.")
  const output = values.language === "css" ? minifyCss(values.text) : minifyHtml(values.text)
  const extension = values.language === "css" ? "css" : "html"
  const inputBytes = new TextEncoder().encode(values.text).length
  const outputBytes = new TextEncoder().encode(output).length
  const saved = inputBytes === 0 ? 0 : Math.max(0, Math.round((1 - outputBytes / inputBytes) * 100))
  return {
    primaryText: output,
    blocks: [
      B.code(values.language, output, { fileName: `minified.${extension}` }),
      B.stats([
        ["Language", values.language.toUpperCase()],
        ["Input", fmt.bytes(inputBytes)],
        ["Output", fmt.bytes(outputBytes)],
        ["Saved", `${saved}%`],
      ]),
    ],
  }
}

export default defineCompute(meta, {
  compute: (values) => (values.operation === "minify" ? minify(values) : format(values)),
})
