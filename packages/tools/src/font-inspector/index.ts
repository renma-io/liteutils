import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { fileInputError, plural } from "../_shared/input.ts"
import { catchFileInput } from "../_shared/files.ts"
import { context2d, createCanvas, encodeCanvas, guardCanvas } from "../_shared/image.ts"
import { fontFamilyName, isFontFile, parseFontMetadata, type FontMetadata } from "./font.ts"

type FontValues = ValuesOf<typeof meta.fields>

const FACE_FAMILY = "LiteutilsFontInspect"

const pngName = (requested: string): string => {
  const stem = requested
    .trim()
    .replace(/\.[a-z0-9]+$/iu, "")
    .trim()
  return `${stem.length > 0 ? stem : "font-preview"}.png`
}

const metadataLines = (metadata: FontMetadata): ReadonlyArray<string> => [
  `Family: ${metadata.family ?? "unavailable"}`,
  `Style: ${metadata.subfamily ?? "unavailable"}`,
  `Full name: ${metadata.fullName ?? "unavailable"}`,
  `PostScript: ${metadata.postScriptName ?? "unavailable"}`,
  `Units per em: ${metadata.unitsPerEm ?? "unavailable"}`,
  `Glyphs: ${metadata.glyphs ?? "unavailable"}`,
  `Weight class: ${metadata.weightClass ?? "unavailable"} · width class: ${metadata.widthClass ?? "unavailable"}`,
  `Vertical metrics: ascender ${metadata.ascender ?? "?"} · descender ${metadata.descender ?? "?"} · line gap ${metadata.lineGap ?? "?"}`,
  `Container: ${metadata.flavor}`,
]

const wrapLine = (
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): ReadonlyArray<string> => {
  if (text.length === 0) return [""]
  const words = text.split(/\s+/u)
  const lines: Array<string> = []
  let current = ""
  for (const word of words) {
    const candidate = current.length === 0 ? word : `${current} ${word}`
    if (context.measureText(candidate).width <= maxWidth || current.length === 0) {
      current = candidate
    } else {
      lines.push(current)
      current = word
    }
  }
  if (current.length > 0) lines.push(current)
  return lines
}

const preview = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: FontValues },
  progress: (pct: number, stage: string) => void,
): Promise<Result> => {
  const file = input.files[0]
  if (file === undefined) return fileInputError("Choose a font file to preview.")
  if (!isFontFile(file)) {
    return fileInputError(
      `${file.name} is not a font this tool can read. Choose a TTF, OTF, WOFF or WOFF2 file.`,
    )
  }
  progress(10, "Reading the font")
  const buffer = await file.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  if (bytes.length < 12) return fileInputError(`${file.name} is too small to be a font file.`)
  const metadata = parseFontMetadata(bytes)
  let face: FontFace
  try {
    face = new FontFace(FACE_FAMILY, buffer)
    await face.load()
    document.fonts.add(face)
  } catch {
    return fileInputError(
      `${file.name} could not be loaded as a font by this browser. Try an uncompressed TTF or OTF file.`,
    )
  }
  try {
    progress(40, "Laying out the specimen")
    const width = Math.max(300, Math.round(input.values.width))
    const size = Math.max(12, Math.round(input.values.size))
    const measureCanvas = createCanvas(width, 40)
    const measure = context2d(measureCanvas)
    measure.font = `${size}px "${FACE_FAMILY}", sans-serif`
    const text =
      input.values.text.trim().length > 0 ? input.values.text : "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    const lines = text.split(/\r?\n/u).flatMap((line) => wrapLine(measure, line, width - 80))
    const lineHeight = Math.round(size * 1.3)
    const header = 132
    const alphabetHeight = 72
    const height = header + Math.max(1, lines.length) * lineHeight + alphabetHeight + 32
    guardCanvas(width, height)
    const canvas = createCanvas(width, height)
    const context = context2d(canvas)
    context.fillStyle = input.values.background
    context.fillRect(0, 0, width, height)
    context.fillStyle = input.values.foreground
    context.textBaseline = "alphabetic"
    context.font = `600 26px system-ui, -apple-system, "Segoe UI", sans-serif`
    context.fillText(fontFamilyName(metadata, file.name), 40, 48)
    context.globalAlpha = 0.7
    context.font = `13px ui-monospace, SFMono-Regular, Menlo, monospace`
    const info = [
      metadata.flavor.toUpperCase(),
      metadata.glyphs === undefined ? "glyph count unavailable" : plural(metadata.glyphs, "glyph"),
      metadata.unitsPerEm === undefined
        ? "units/em unavailable"
        : `${metadata.unitsPerEm} units/em`,
      metadata.weightClass === undefined ? "" : `weight ${metadata.weightClass}`,
    ].filter((value) => value.length > 0)
    context.fillText(info.join(" · "), 40, 86)
    context.globalAlpha = 1
    context.font = `${size}px "${FACE_FAMILY}", sans-serif`
    for (const [index, line] of lines.entries()) {
      context.fillText(line, 40, header + index * lineHeight)
    }
    context.globalAlpha = 0.8
    context.font = `22px "${FACE_FAMILY}", sans-serif`
    context.fillText(
      "ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789",
      40,
      header + lines.length * lineHeight + 46,
    )
    context.globalAlpha = 1
    progress(80, "Encoding PNG")
    const encoded = await encodeCanvas(canvas, "png")
    const name = pngName(input.values.outputName)
    progress(100, "Done")
    return {
      blocks: [
        B.file(name, encoded.mime, encoded.blob),
        B.stats([
          ["Family", metadata.family ?? "unavailable"],
          ["Style", metadata.subfamily ?? "unavailable"],
          ["Glyphs", metadata.glyphs === undefined ? "unavailable" : String(metadata.glyphs)],
          [
            "Units per em",
            metadata.unitsPerEm === undefined ? "unavailable" : String(metadata.unitsPerEm),
          ],
          ["Sheet", `${width} × ${height} px`],
        ]),
        B.code("text", metadataLines(metadata).join("\n"), { fileName: "font-metadata.txt" }),
      ],
      primaryText: [
        `Font preview · ${fontFamilyName(metadata, file.name)}`,
        ...metadataLines(metadata),
        `Sheet: ${width} × ${height} px · output ${name}`,
      ].join("\n"),
    }
  } finally {
    document.fonts.delete(face)
  }
}

/**
 * FontFace loading and canvas drawing need the page, so the preview stays on
 * the main thread. Expected bad input (a non-font or a corrupt file) becomes a
 * notice block.
 */
export default defineJob(meta, {
  runsIn: "main",
  run: (input, ctx) =>
    catchFileInput(ctx.signal, "Could not preview this font", async () =>
      preview(input, ctx.progress),
    ),
})
