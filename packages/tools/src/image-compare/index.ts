import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  abortIfNeeded,
  canvasFromImage,
  catchImageInput,
  clamp,
  context2d,
  createCanvas,
  decodeImage,
  encodeCanvas,
  guardCanvas,
  ImageInputError,
  inspectImageDimensions,
  requireImageFile,
  withSuffix,
} from "../_shared/image.ts"
import { digestHex } from "../_shared/crypto.ts"

type CompareValues = ValuesOf<typeof meta.fields>

export interface PixelComparison {
  readonly difference: Uint8ClampedArray
  readonly mean: number
  readonly maxDifference: number
  readonly changed: number
  readonly changedPercent: number
}

/** The frozen pixel loop: per-channel difference, 3× amplification, count > 8. */
export const comparePixels = (
  first: Uint8ClampedArray,
  second: Uint8ClampedArray,
): PixelComparison => {
  const difference = new Uint8ClampedArray(first.length)
  let totalDifference = 0
  let maxDifference = 0
  let changed = 0
  for (let index = 0; index < first.length; index += 4) {
    const dr = Math.abs((first[index] ?? 0) - (second[index] ?? 0))
    const dg = Math.abs((first[index + 1] ?? 0) - (second[index + 1] ?? 0))
    const db = Math.abs((first[index + 2] ?? 0) - (second[index + 2] ?? 0))
    const average = (dr + dg + db) / 3
    const strongest = Math.max(dr, dg, db)
    totalDifference += average
    if (strongest > maxDifference) maxDifference = strongest
    if (strongest > 8) changed += 1
    difference[index] = Math.min(255, dr * 3)
    difference[index + 1] = Math.min(255, dg * 3)
    difference[index + 2] = Math.min(255, db * 3)
    difference[index + 3] = 255
  }
  const pixelCount = first.length / 4
  return {
    difference,
    mean: pixelCount === 0 ? 0 : totalDifference / pixelCount,
    maxDifference,
    changed,
    changedPercent: pixelCount === 0 ? 0 : (changed / pixelCount) * 100,
  }
}

export const comparisonSuffix = (mode: string): string =>
  mode === "difference" ? "-difference" : "-side-by-side"

const hashOf = async (file: File): Promise<string> => {
  if (file.size > 50_000_000) return ""
  try {
    return digestHex("SHA-256", new Uint8Array(await file.arrayBuffer()))
  } catch {
    return ""
  }
}

const fingerprint = (hash: string): string =>
  hash.length > 0 ? `${hash.slice(0, 12)}…` : "unavailable"

const compare = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: CompareValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const firstFile = input.files[0]
  if (firstFile === undefined) throw new ImageInputError("Choose two images to compare.")
  requireImageFile(firstFile)
  const secondFile = input.files[1]
  abortIfNeeded(signal)
  progress(8, "Reading images")
  const first = await decodeImage(firstFile)
  let second: Awaited<ReturnType<typeof decodeImage>> | undefined
  try {
    if (secondFile !== undefined) {
      requireImageFile(secondFile)
      second = await decodeImage(secondFile)
    }
    const other = second ?? first
    const width = first.width
    const height = first.height
    guardCanvas(width, height)
    abortIfNeeded(signal)
    progress(30, "Comparing pixels")
    const firstCanvas = canvasFromImage(first, width, height)
    const secondCanvas = canvasFromImage(other, width, height)
    const firstPixels = context2d(firstCanvas, true).getImageData(0, 0, width, height)
    const secondPixels = context2d(secondCanvas, true).getImageData(0, 0, width, height)
    const comparison = comparePixels(firstPixels.data, secondPixels.data)
    const mode = input.values.mode === "difference" ? "difference" : "side-by-side"
    const gap = Math.round(clamp(input.values.gap, 0, 64))
    let output: HTMLCanvasElement
    if (mode === "difference") {
      output = createCanvas(width, height)
      context2d(output).putImageData(
        new ImageData(Uint8ClampedArray.from(comparison.difference), width, height),
        0,
        0,
      )
    } else {
      guardCanvas(width * 2 + gap, height)
      output = createCanvas(width * 2 + gap, height)
      const context = context2d(output)
      context.fillStyle = "#F4F0E8"
      context.fillRect(0, 0, output.width, output.height)
      context.drawImage(firstCanvas, 0, 0)
      context.drawImage(secondCanvas, width + gap, 0)
    }
    abortIfNeeded(signal)
    progress(75, "Encoding comparison")
    const encoded = await encodeCanvas(output, "png")
    const suffix = comparisonSuffix(mode)
    const name = withSuffix(firstFile.name, suffix, encoded.extension)
    const hashA = await hashOf(firstFile)
    const hashB = secondFile === undefined ? hashA : await hashOf(secondFile)
    const pixelCount = width * height
    const mean = pixelCount === 0 ? 0 : comparison.mean
    const lines = [
      mode === "difference"
        ? `Difference view: ${width}×${height}`
        : `Side by side: ${width}×${height} each`,
      `${firstFile.name} vs ${secondFile?.name ?? firstFile.name}`,
      ...(secondFile === undefined
        ? ["Only one image was staged, so it was compared with itself."]
        : []),
      ...(secondFile !== undefined && (other.width !== width || other.height !== height)
        ? [`The second image was scaled from ${other.width}×${other.height} to ${width}×${height}.`]
        : []),
      ...(input.files.length > 2 ? ["Only the first two staged images were used."] : []),
      "",
      `SHA-256 A: ${fingerprint(hashA)}`,
      `SHA-256 B: ${fingerprint(hashB)}`,
      ...(hashA.length > 0 && hashB.length > 0
        ? [hashA === hashB ? "Files are byte-identical." : "Files differ byte-for-byte."]
        : []),
      "",
      `Mean pixel difference: ${mean.toFixed(1)} / 255`,
      `Maximum channel difference: ${comparison.maxDifference}`,
      `Pixels changed: ${comparison.changedPercent.toFixed(1)}%`,
      ...(mode === "difference" ? ["Differences are amplified 3× in the preview."] : []),
    ]
    progress(100, "Done")
    return {
      blocks: [
        B.file(name, encoded.mime, new File([encoded.blob], name, { type: encoded.mime })),
        B.stats([
          ["View", mode === "difference" ? "Difference" : "Side by side"],
          ["Mean difference", `${mean.toFixed(1)} / 255`],
          ["Maximum", String(comparison.maxDifference)],
          ["Changed", `${comparison.changedPercent.toFixed(1)}%`],
        ]),
        B.text(lines.join("\n"), { mono: true }),
      ],
      primaryText: lines.join("\n"),
    }
  } finally {
    second?.close()
    first.close()
  }
}

/**
 * The comparison is a canvas job on the main thread. Pixels, hashes and notes
 * keep the frozen page's measurements and wording.
 */
export default defineJob(meta, {
  runsIn: "main",
  inspect: inspectImageDimensions,
  run: (input, ctx) =>
    catchImageInput(ctx.signal, "Could not compare these images", async () =>
      compare(input, ctx.progress, ctx.signal),
    ),
})
