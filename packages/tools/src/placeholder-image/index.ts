import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  context2d,
  createCanvas,
  encodeCanvas,
  exportFormat,
  guardCanvas,
} from "../_shared/image.ts"
import {
  labelSize,
  outputNameForFormat,
  placeholderSvg,
  sizeTextSize,
  type PlaceholderFormat,
} from "./placeholder.ts"

type PlaceholderValues = ValuesOf<typeof meta.fields>

const render = async (
  values: PlaceholderValues,
  progress: (pct: number, stage: string) => void,
): Promise<Result> => {
  const width = Math.max(1, Math.round(values.width))
  const height = Math.max(1, Math.round(values.height))
  const format: PlaceholderFormat = values.format === "svg" ? "svg" : "png"
  const name = outputNameForFormat(values.outputName, format)
  const label = values.label.trim()

  if (format === "svg") {
    progress(60, "Writing SVG")
    const svg = placeholderSvg({
      width,
      height,
      label,
      showSize: values.showSize,
      guides: values.guides,
      background: values.background,
      foreground: values.foreground,
      format,
      outputName: name,
    })
    const file = new File([svg], name, { type: "image/svg+xml" })
    progress(100, "Done")
    return {
      blocks: [
        B.file(name, "image/svg+xml", file),
        B.stats([
          ["Size", `${width} × ${height} px`],
          ["Format", "SVG"],
          ["Label", label.length > 0 ? label : "(none)"],
        ]),
      ],
      primaryText: `Generated ${width} × ${height} SVG placeholder ${name}`,
    }
  }

  guardCanvas(width, height)
  progress(30, "Drawing placeholder")
  const canvas = createCanvas(width, height)
  const context = context2d(canvas)
  context.fillStyle = values.background
  context.fillRect(0, 0, width, height)
  if (values.guides) {
    context.save()
    context.globalAlpha = 0.12
    context.strokeStyle = values.foreground
    context.lineWidth = 1
    for (const third of [1, 2]) {
      context.beginPath()
      context.moveTo((width * third) / 3, 0)
      context.lineTo((width * third) / 3, height)
      context.stroke()
      context.beginPath()
      context.moveTo(0, (height * third) / 3)
      context.lineTo(width, (height * third) / 3)
      context.stroke()
    }
    context.restore()
  }
  context.fillStyle = values.foreground
  context.textAlign = "center"
  context.textBaseline = "middle"
  const labelPx = labelSize(width, height)
  const sizePx = sizeTextSize(width, height)
  const labelY = label.length > 0 && values.showSize ? height * 0.45 : height / 2
  if (label.length > 0) {
    context.font = `600 ${labelPx}px system-ui, -apple-system, "Segoe UI", sans-serif`
    context.fillText(label, width / 2, labelY)
  }
  if (values.showSize) {
    context.save()
    context.globalAlpha = 0.7
    context.font = `${sizePx}px ui-monospace, SFMono-Regular, Menlo, monospace`
    context.fillText(
      `${width} × ${height}`,
      width / 2,
      label.length > 0 ? labelY + labelPx * 0.9 : height / 2,
    )
    context.restore()
  }
  progress(75, "Encoding PNG")
  const encoded = await encodeCanvas(canvas, exportFormat(format, "png"))
  const file = new File([encoded.blob], name, { type: encoded.mime })
  progress(100, "Done")
  return {
    blocks: [
      B.file(name, encoded.mime, file),
      B.stats([
        ["Size", `${width} × ${height} px`],
        ["Format", "PNG"],
        ["Label", label.length > 0 ? label : "(none)"],
        ["Bytes", `${encoded.blob.size.toLocaleString("en-US")}`],
      ]),
    ],
    primaryText: `Generated ${width} × ${height} PNG placeholder ${name}`,
  }
}

/**
 * The no-input job has no decode step. SVG is built as text and PNG uses the
 * canvas, so both stay local and neither needs a worker dependency.
 */
export default defineJob(meta, {
  runsIn: "main",
  run: (input, ctx) => render(input.values, ctx.progress),
})
