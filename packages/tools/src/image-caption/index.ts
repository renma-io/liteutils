import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import {
  abortIfNeeded,
  canvasFromImage,
  catchImageInput,
  clamp,
  context2d,
  decodeImage,
  encodeCanvas,
  ImageInputError,
  inspectImageDimensions,
  requireImageFile,
} from "../_shared/image.ts"
import { meta } from "./meta.ts"
import {
  captionBlockTop,
  captionFontSize,
  captionLineHeight,
  captionPadding,
  captionReceipt,
  firstBaseline,
  wrapText,
  type CaptionMode,
  type CaptionPosition,
} from "./caption.ts"

type CaptionValues = ValuesOf<typeof meta.fields>

const outputName = (requested: string, fallback: string): string => {
  const stem = requested
    .trim()
    .replace(/\.[a-z0-9]+$/iu, "")
    .trim()
  return `${stem.length > 0 ? stem : fallback.replace(/\.[a-z0-9]+$/iu, "")}.png`
}

const drawCentered = (
  context: CanvasRenderingContext2D,
  lines: ReadonlyArray<string>,
  x: number,
  firstY: number,
  lineHeight: number,
  color: string,
  outline: boolean,
  fontSize: number,
): void => {
  context.textAlign = "center"
  context.textBaseline = "alphabetic"
  context.fillStyle = color
  if (outline) {
    context.strokeStyle = "#000000"
    context.lineWidth = Math.max(2, Math.round(fontSize * 0.12))
    context.lineJoin = "round"
  }
  for (const [index, line] of lines.entries()) {
    const y = firstY + index * lineHeight
    if (outline) context.strokeText(line, x, y)
    context.fillText(line, x, y)
  }
}

const render = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: CaptionValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const source = input.files[0]
  if (source === undefined) throw new ImageInputError("Choose an image to add text to.")
  requireImageFile(source)
  const values = input.values
  const mode: CaptionMode =
    values.mode === "meme" || values.mode === "text" ? values.mode : "caption"
  const caption = values.text.trim()
  if (mode !== "meme" && caption.length === 0) {
    throw new ImageInputError("Add the text you want to draw on the image.")
  }
  const top = values.topText.trim().toUpperCase()
  const bottom = values.bottomText.trim().toUpperCase()
  if (mode === "meme" && top.length === 0 && bottom.length === 0) {
    throw new ImageInputError("Add a top or bottom line for the meme.")
  }
  abortIfNeeded(signal)
  progress(10, `Reading ${source.name}`)
  const decoded = await decodeImage(source)
  try {
    abortIfNeeded(signal)
    progress(35, "Laying out text")
    const canvas = canvasFromImage(decoded, decoded.width, decoded.height)
    const context = context2d(canvas)
    const fontSize = captionFontSize(decoded.height, values.fontSize)
    const padding = captionPadding(decoded.width, decoded.height, values.padding)
    const maxWidth = Math.max(1, decoded.width - padding * 2)
    const lineHeight = captionLineHeight(fontSize, mode)
    const font =
      mode === "meme"
        ? `900 ${fontSize}px Impact, "Arial Black", system-ui, sans-serif`
        : `700 ${fontSize}px "Public Sans", system-ui, sans-serif`
    context.font = font
    const measure = (text: string): number => context.measureText(text).width
    let lines = 0
    if (mode === "meme") {
      const upper = values.uppercase ? top : values.topText.trim()
      const lower = values.uppercase ? bottom : values.bottomText.trim()
      const topLines = upper.length === 0 ? [] : wrapText(upper, maxWidth, measure)
      const bottomLines = lower.length === 0 ? [] : wrapText(lower, maxWidth, measure)
      lines = topLines.length + bottomLines.length
      const color = values.color
      if (topLines.length > 0) {
        drawCentered(
          context,
          topLines,
          decoded.width / 2,
          firstBaseline(padding, fontSize, false, padding),
          lineHeight,
          color,
          values.outline,
          fontSize,
        )
      }
      if (bottomLines.length > 0) {
        const firstY = decoded.height - padding - (bottomLines.length - 1) * lineHeight
        drawCentered(
          context,
          bottomLines,
          decoded.width / 2,
          firstY,
          lineHeight,
          color,
          values.outline,
          fontSize,
        )
      }
    } else {
      lines = wrapText(caption, maxWidth, measure).length
      const textLines = wrapText(caption, maxWidth, measure)
      const bandPadding = values.band ? Math.max(6, Math.round(lineHeight * 0.45)) : 0
      const blockHeight = textLines.length * lineHeight + bandPadding * 2
      const blockTop = captionBlockTop({
        imageHeight: decoded.height,
        blockHeight,
        position: values.position as CaptionPosition,
        padding,
      })
      if (values.band) {
        context.save()
        context.globalAlpha = clamp(values.opacity, 0, 100) / 100
        context.fillStyle = values.bandColor
        context.fillRect(0, blockTop, decoded.width, blockHeight)
        context.restore()
      }
      drawCentered(
        context,
        textLines,
        decoded.width / 2,
        firstBaseline(blockTop, fontSize, values.band, bandPadding * 2),
        lineHeight,
        values.color,
        false,
        fontSize,
      )
    }
    abortIfNeeded(signal)
    progress(75, "Encoding PNG")
    const encoded = await encodeCanvas(canvas, "png")
    const name = outputName(values.outputName, mode === "meme" ? "meme.png" : "captioned.png")
    progress(100, "Done")
    const receipt = captionReceipt({
      mode,
      sourceName: source.name,
      width: decoded.width,
      height: decoded.height,
      outputName: name,
      outputBytes: encoded.blob.size,
      lines,
    })
    return {
      blocks: [
        B.file(name, encoded.mime, new File([encoded.blob], name, { type: encoded.mime })),
        B.stats([
          ["Canvas", `${decoded.width} × ${decoded.height} px`],
          ["Text lines", String(lines)],
          ["Font size", `${fontSize} px`],
          ["Output", `${name} · ${encoded.blob.size} B`],
        ]),
        B.text(receipt),
      ],
      primaryText: receipt,
    }
  } finally {
    decoded.close()
  }
}

/**
 * Canvas text drawing is a DOM operation, so this job runs in the tab rather
 * than a worker. The preset only changes the layout the same renderer uses.
 */
export default defineJob(meta, {
  runsIn: "main",
  inspect: inspectImageDimensions,
  run: (input, ctx) =>
    catchImageInput(ctx.signal, "Could not add text to this image", async () =>
      render(input, ctx.progress, ctx.signal),
    ),
})
