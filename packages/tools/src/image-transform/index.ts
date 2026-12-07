import { B, defineJob, type Block, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  abortIfNeeded,
  canvasBlob,
  catchImageInput,
  context2d,
  createCanvas,
  decodeImage,
  formatBytes,
  guardCanvas,
  ImageInputError,
  inspectImageDimensions,
  requireImageFile,
} from "../_shared/image.ts"
import { messageOf } from "../_shared/input.ts"
import { ensureZipName, uniqueZipPath, zipBytes } from "../_shared/zip.ts"
import {
  drawTransform,
  normalizedAngle,
  operationLabel,
  planTransform,
  transformEntryName,
  transformSuffix,
  type TransformPlan,
  type TransformValues,
} from "./transform.ts"

type JobValues = ValuesOf<typeof meta.fields>

interface RenderedImage {
  readonly file: File
  readonly name: string
  readonly plan: TransformPlan
  readonly blobSize: number
  readonly sourceWidth: number
  readonly sourceHeight: number
}

const flipWords = (flip: TransformValues["flip"]): string => {
  if (flip === "h") return "horizontally"
  if (flip === "v") return "vertically"
  return "both ways"
}

const flipPhrase = (flip: TransformValues["flip"]): string => {
  if (flip === "none") return ""
  if (flip === "both") return " and flipped both ways"
  return ` and flipped ${flipWords(flip)}`
}

const summaryFor = (fileName: string, rendered: RenderedImage, values: TransformValues): string => {
  const size = `${rendered.plan.width}×${rendered.plan.height}`
  const source = `${rendered.sourceWidth}×${rendered.sourceHeight}`
  const name = rendered.name
  if (values.operation === "crop") {
    return values.cropShape === "circle"
      ? `Circle-cropped ${fileName} to ${size} and saved ${name}.`
      : `Cropped ${fileName} from ${source} to ${size} and saved ${name}.`
  }
  if (values.operation === "rotate") {
    const angle = normalizedAngle(values.angle)
    if (angle === 0 && values.flip !== "none") {
      return `Flipped ${fileName} ${flipWords(values.flip)} and saved ${name}.`
    }
    return `Rotated ${fileName} ${angle}° clockwise${flipPhrase(values.flip)} and saved ${name}. ${source} → ${size}.`
  }
  if (values.operation === "frame") {
    return `Framed ${fileName} at ${size} with a ${rendered.plan.borderWidth}px border and saved ${name}.`
  }
  return `Rounded the corners of ${fileName} at ${rendered.plan.radius}px and saved ${name}. ${source}.`
}

const renderOne = async (
  file: File,
  values: TransformValues,
  signal: AbortSignal,
): Promise<RenderedImage> => {
  requireImageFile(file)
  const decoded = await decodeImage(file)
  try {
    const plan = planTransform(decoded.width, decoded.height, values)
    guardCanvas(plan.width, plan.height)
    abortIfNeeded(signal)
    const canvas = createCanvas(plan.width, plan.height)
    const context = context2d(canvas)
    drawTransform(context, decoded.source, plan, decoded.width, decoded.height)
    const blob = await canvasBlob(canvas, "image/png")
    const name = transformEntryName(file.name, transformSuffix(values))
    return {
      file: new File([blob], name, { type: "image/png" }),
      name,
      plan,
      blobSize: blob.size,
      sourceWidth: decoded.width,
      sourceHeight: decoded.height,
    }
  } finally {
    decoded.close()
  }
}

const runSingle = async (
  file: File,
  values: JobValues,
  signal: AbortSignal,
  progress: (pct: number, stage: string) => void,
): Promise<Result> => {
  abortIfNeeded(signal)
  progress(10, "Reading image")
  const rendered = await renderOne(file, values, signal)
  abortIfNeeded(signal)
  progress(100, "Done")
  const summary = summaryFor(file.name, rendered, values)
  return {
    blocks: [
      B.file(rendered.name, "image/png", rendered.file),
      B.stats([
        ["Operation", operationLabel(values.operation)],
        [
          "Dimensions",
          `${rendered.sourceWidth} × ${rendered.sourceHeight} → ${rendered.plan.width} × ${rendered.plan.height}`,
        ],
        ["Output", `PNG · ${formatBytes(rendered.blobSize)}`],
      ]),
    ],
    primaryText: summary,
  }
}

interface BatchRecord {
  readonly input: string
  readonly output: string
  readonly dimensions: string
  readonly before: string
  readonly after: string
}

const runBatch = async (
  files: ReadonlyArray<File>,
  values: JobValues,
  presetSlug: string,
  signal: AbortSignal,
  progress: (pct: number, stage: string) => void,
): Promise<Result> => {
  const used = new Set<string>()
  const entries: Array<{ readonly name: string; readonly bytes: Uint8Array }> = []
  const records: Array<BatchRecord> = []
  const failures: Array<string> = []
  let sourceBytes = 0
  let outputBytes = 0

  for (const [index, file] of files.entries()) {
    abortIfNeeded(signal)
    progress(5 + Math.round((index / files.length) * 85), `Transforming ${file.name}`)
    try {
      const rendered = await renderOne(file, values, signal)
      const bytes = new Uint8Array(await rendered.file.arrayBuffer())
      const name = uniqueZipPath(rendered.name, used)
      entries.push({ name, bytes })
      records.push({
        input: file.name,
        output: name,
        dimensions: `${rendered.sourceWidth}×${rendered.sourceHeight} → ${rendered.plan.width}×${rendered.plan.height}`,
        before: formatBytes(file.size),
        after: formatBytes(bytes.byteLength),
      })
      sourceBytes += file.size
      outputBytes += bytes.byteLength
    } catch (cause) {
      if (signal.aborted) throw cause
      failures.push(`${file.name}: ${messageOf(cause)}`)
    }
  }

  if (entries.length === 0) {
    const body = [
      `0 of ${files.length} images transformed. No ZIP was created.`,
      "",
      "Skipped:",
      ...failures.map((line) => `- ${line}`),
      "",
      "Nothing was uploaded. Try a PNG, JPEG, WebP, GIF, or SVG and run again.",
    ].join("\n")
    return {
      blocks: [B.notice("error", "No images could be transformed", body)],
      primaryText: body,
    }
  }

  abortIfNeeded(signal)
  progress(95, "Writing ZIP")
  const archiveName = ensureZipName(presetSlug, "image-transform.zip")
  const zipped = await zipBytes(entries)
  abortIfNeeded(signal)
  const archive = new File([Uint8Array.from(zipped)], archiveName, { type: "application/zip" })
  const summary = `${operationLabel(values.operation)} · ${records.length} of ${files.length} images · PNG`
  const totals = `${formatBytes(sourceBytes)} → ${formatBytes(outputBytes)}`
  const zipLine = `ZIP: ${archiveName} (${formatBytes(zipped.byteLength)})`
  const recordLines = records.map(
    (record) =>
      `${record.input} → ${record.output} · ${record.dimensions} · ${record.before} → ${record.after}`,
  )
  const blocks: Array<Block> = [
    B.file(archiveName, "application/zip", archive),
    B.stats([
      ["Transformed", `${records.length} of ${files.length}`],
      ["Format", "PNG"],
      ["Source", formatBytes(sourceBytes)],
      ["Output", totals],
      ["ZIP", formatBytes(zipped.byteLength)],
    ]),
    B.table(
      ["Input", "Output", "Dimensions", "Before", "After"],
      records.map((record) => [
        record.input,
        record.output,
        record.dimensions,
        record.before,
        record.after,
      ]),
    ),
  ]
  if (failures.length > 0) {
    blocks.push(
      B.notice(
        "warn",
        `${failures.length} ${failures.length === 1 ? "image was" : "images were"} skipped`,
        failures.join("\n"),
      ),
    )
  }
  progress(100, "Done")
  return {
    blocks,
    primaryText: [
      summary,
      totals,
      zipLine,
      "",
      ...recordLines,
      ...(failures.length > 0 ? ["", "Skipped:", ...failures.map((line) => `- ${line}`)] : []),
      "",
      "Each image is a PNG, and duplicate names gain a number so the ZIP keeps every result.",
    ].join("\n"),
  }
}

const transform = async (
  input: {
    readonly files: ReadonlyArray<File>
    readonly values: JobValues
    readonly presetSlug: string
  },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  if (input.files.length === 0) throw new ImageInputError("Choose at least one image to transform.")
  if (input.files.length === 1) {
    const file = input.files[0]
    if (file === undefined) throw new ImageInputError("Choose at least one image to transform.")
    return runSingle(file, input.values, signal, progress)
  }
  return runBatch(input.files, input.values, input.presetSlug, signal, progress)
}

/**
 * Canvas decoding and encoding only exist on the main thread. One image
 * returns a PNG; two or more return one ZIP whose entries keep every stem and
 * add a number when two outputs would collide.
 */
export default defineJob(meta, {
  runsIn: "main",
  inspect: inspectImageDimensions,
  run: (input, ctx) =>
    catchImageInput(ctx.signal, "Could not transform these images", async () =>
      transform(input, ctx.progress, ctx.signal),
    ),
})
