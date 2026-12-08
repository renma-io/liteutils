import { B, defineJob } from "@liteutils/toolkit"
import {
  ImageInputError,
  createCanvas,
  context2d,
  encodeCanvas,
  guardCanvas,
} from "../_shared/image.ts"
import { meta } from "./meta.ts"
import { expandTabs, tokenizeLine } from "./render.ts"

const FONT_STACK =
  'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace'
const MAX_LINES = 300
const MAX_WIDTH = 3200

interface Theme {
  readonly background: string
  readonly text: string
  readonly gutter: string
  readonly gutterLine: string
  readonly keyword: string
  readonly string: string
  readonly comment: string
  readonly number: string
}

const THEMES: Readonly<Record<"dark" | "light", Theme>> = {
  dark: {
    background: "#0b1020",
    text: "#e5e7eb",
    gutter: "#64748b",
    gutterLine: "#1e293b",
    keyword: "#c084fc",
    string: "#86efac",
    comment: "#94a3b8",
    number: "#fbbf24",
  },
  light: {
    background: "#f8fafc",
    text: "#1f2937",
    gutter: "#64748b",
    gutterLine: "#e2e8f0",
    keyword: "#7c3aed",
    string: "#047857",
    comment: "#64748b",
    number: "#b45309",
  },
}

const colourFor = (theme: Theme, kind: string): string => {
  if (kind === "keyword") return theme.keyword
  if (kind === "string") return theme.string
  if (kind === "comment") return theme.comment
  if (kind === "number") return theme.number
  return theme.text
}

const languageLabel = (language: string): string =>
  language === "plain"
    ? "plain text"
    : language === "javascript"
      ? "JavaScript"
      : language === "typescript"
        ? "TypeScript"
        : language === "json"
          ? "JSON"
          : language === "sql"
            ? "SQL"
            : language === "python"
              ? "Python"
              : language === "bash"
                ? "shell"
                : language === "css"
                  ? "CSS"
                  : language === "html"
                    ? "HTML"
                    : language === "yaml"
                      ? "YAML"
                      : "Markdown"

export default defineJob(meta, {
  runsIn: "main",
  inspect: async (file) => {
    try {
      const text = await file.text()
      return [
        { label: "Lines", value: String(text.split(/\r?\n/u).length) },
        { label: "Characters", value: text.length.toLocaleString("en-US") },
      ]
    } catch {
      return [{ label: "Read", value: "Could not read this text file" }]
    }
  },
  run: async ({ files, values }, ctx) => {
    ctx.progress(10, "Reading the snippet")
    const file = files[0]
    const source = file === undefined ? values.code : await file.text()
    const normalized = source.replaceAll("\r\n", "\n").replaceAll("\r", "\n")
    if (normalized.trim().length === 0) {
      return {
        blocks: [
          B.notice(
            "error",
            "Nothing to render.",
            "Paste a code snippet or drop a text file with at least one visible character.",
          ),
        ],
      }
    }

    const allLines = normalized.split("\n")
    const omitted = Math.max(0, allLines.length - MAX_LINES)
    const lines = allLines
      .slice(0, MAX_LINES)
      .map((line) => expandTabs(line))
      .concat(omitted > 0 ? [`… ${omitted} more line${omitted === 1 ? "" : "s"} not shown`] : [])

    const theme = THEMES[values.theme]
    const fontSize = Math.round(values.fontSize)
    const padding = Math.round(values.padding)
    const lineHeight = Math.ceil(fontSize * 1.55)
    const font = `${fontSize}px ${FONT_STACK}`
    const digits = String(lines.length).length
    const gutter = values.lineNumbers ? Math.ceil(digits * fontSize * 0.62) + 24 : 0

    const probe = context2d(createCanvas(4, 4))
    probe.font = font
    const widest = Math.max(...lines.map((line) => probe.measureText(line).width), 0)
    const width = Math.min(MAX_WIDTH, Math.max(240, Math.ceil(padding * 2 + gutter + widest + 8)))
    const height = Math.ceil(padding * 2 + lines.length * lineHeight)

    try {
      guardCanvas(width, height)
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "That snippet would make an image that is too large.",
            cause instanceof ImageInputError
              ? cause.message
              : "Reduce the font size, the padding or the number of lines.",
          ),
        ],
      }
    }

    ctx.progress(40, "Drawing the code")
    const canvas = createCanvas(width, height)
    const context = context2d(canvas)
    context.fillStyle = theme.background
    context.fillRect(0, 0, width, height)
    context.textBaseline = "top"
    context.font = font

    if (values.lineNumbers) {
      context.strokeStyle = theme.gutterLine
      context.lineWidth = 1
      context.beginPath()
      context.moveTo(padding + gutter - 12.5, padding)
      context.lineTo(padding + gutter - 12.5, height - padding)
      context.stroke()
    }

    for (const [index, line] of lines.entries()) {
      const y = padding + index * lineHeight
      if (values.lineNumbers) {
        context.textAlign = "right"
        context.fillStyle = theme.gutter
        context.fillText(String(index + 1), padding + gutter - 22, y)
        context.textAlign = "left"
      }
      let x = padding + gutter
      for (const token of tokenizeLine(line, values.language)) {
        context.fillStyle = colourFor(theme, token.kind)
        context.fillText(token.text, x, y)
        x += context.measureText(token.text).width
        if (x > width - padding) break
      }
    }

    ctx.progress(75, "Encoding the PNG")
    const encoded = await encodeCanvas(canvas, "png")
    ctx.progress(100, "Done")
    const name = "code-image.png"
    return {
      primaryText: `Rendered ${lines.length} lines of ${languageLabel(values.language)} as a ${width} × ${height} PNG.`,
      blocks: [
        B.file(name, encoded.mime, encoded.blob, {
          caption: `${width} × ${height} · ${values.theme} theme`,
        }),
        B.stats([
          ["Image", `${width} × ${height} px`],
          ["Lines", String(allLines.length)],
          ["Language", languageLabel(values.language)],
          ["Theme", values.theme === "dark" ? "Dark" : "Light"],
          ["Lines omitted", omitted === 0 ? "None" : String(omitted)],
        ]),
        B.notice(
          "info",
          "Drawn from local assets.",
          "The image uses the monospace font installed on this device and a built-in colouring rule. No font, library or image was downloaded.",
        ),
      ],
    }
  },
})
