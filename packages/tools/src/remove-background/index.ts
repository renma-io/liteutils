import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  abortIfNeeded,
  canvasBlob,
  canvasFromImage,
  catchImageInput,
  clamp,
  context2d,
  createCanvas,
  decodeImage,
  ImageInputError,
  type ImageRgb,
  inspectImageDimensions,
  nearestSeedDistance,
  normalizeHexColor,
  parseHexColor,
  percentLabel,
  requireImageFile,
  withSuffix,
} from "../_shared/image.ts"

type BackgroundValues = ValuesOf<typeof meta.fields>

const MAX_PIXELS = 24_000_000
const DEFAULT_COLOR = "#00FF00"

/**
 * The frozen corner-seeded flood fill. Pixels within the tolerance of a corner
 * colour become transparent; a soften pass fades the matching boundary. The
 * RGBA buffer is edited in place and the removed-pixel count is returned.
 */
export const liftBackgroundPixels = (
  data: Uint8ClampedArray,
  width: number,
  height: number,
  tolerancePercent: number,
): number => {
  const pixelCount = width * height
  if (pixelCount <= 0) return 0
  const seedAt = (x: number, y: number): ImageRgb => {
    const offset = (y * width + x) * 4
    return {
      r: data[offset] ?? 0,
      g: data[offset + 1] ?? 0,
      b: data[offset + 2] ?? 0,
    }
  }
  const seeds = [
    seedAt(0, 0),
    seedAt(width - 1, 0),
    seedAt(0, height - 1),
    seedAt(width - 1, height - 1),
  ]
  const threshold = (clamp(tolerancePercent, 0, 100) / 100) * 200
  const state = new Uint8Array(pixelCount)
  const queue = new Int32Array(pixelCount)
  let head = 0
  let tail = 0
  let removed = 0
  const consider = (index: number): void => {
    if (state[index] !== 0) return
    if (nearestSeedDistance(data, index * 4, seeds) > threshold) {
      state[index] = 2
      return
    }
    state[index] = 1
    data[index * 4 + 3] = 0
    removed += 1
    queue[tail] = index
    tail += 1
  }
  consider(0)
  consider(width - 1)
  consider(pixelCount - width)
  consider(pixelCount - 1)
  while (head < tail) {
    const index = queue[head] ?? 0
    head += 1
    const x = index % width
    const y = (index / width) | 0
    if (x > 0) consider(index - 1)
    if (x < width - 1) consider(index + 1)
    if (y > 0) consider(index - width)
    if (y < height - 1) consider(index + width)
  }
  if (threshold > 0) {
    const span = Math.max(1, threshold * 0.75)
    for (let index = 0; index < pixelCount; index += 1) {
      if (state[index] === 1) continue
      const x = index % width
      const y = (index / width) | 0
      const touchesRemoved =
        (x > 0 && state[index - 1] === 1) ||
        (x < width - 1 && state[index + 1] === 1) ||
        (y > 0 && state[index - width] === 1) ||
        (y < height - 1 && state[index + width] === 1)
      if (!touchesRemoved) continue
      const distance = nearestSeedDistance(data, index * 4, seeds)
      if (distance > threshold + span) continue
      const alpha = Math.round(clamp((distance - threshold) / span, 0, 1) * 255)
      data[index * 4 + 3] = Math.min(data[index * 4 + 3] ?? 255, alpha)
    }
  }
  return removed
}

const chromaOf = (
  red: number,
  green: number,
  blue: number,
): { readonly cb: number; readonly cr: number } => ({
  cb: -0.1687 * red - 0.3313 * green + 0.5 * blue + 128,
  cr: 0.5 * red - 0.4187 * green - 0.0813 * blue + 128,
})

const keyedDistance = (
  red: number,
  green: number,
  blue: number,
  key: ImageRgb,
  chroma: boolean,
): number => {
  if (!chroma) {
    return Math.sqrt((red - key.r) ** 2 + (green - key.g) ** 2 + (blue - key.b) ** 2)
  }
  const pixel = chromaOf(red, green, blue)
  const target = chromaOf(key.r, key.g, key.b)
  return Math.sqrt((pixel.cb - target.cb) ** 2 + (pixel.cr - target.cr) ** 2)
}

/**
 * Remove every pixel close to one key colour. Chroma mode compares Cb/Cr so
 * shadows on a green screen still match; exact mode compares full RGB distance.
 * A narrow feather fades the edge instead of leaving a hard cut.
 */
export const removeKeyedPixels = (
  data: Uint8ClampedArray,
  width: number,
  height: number,
  key: ImageRgb,
  tolerancePercent: number,
  chroma: boolean,
): number => {
  const pixelCount = width * height
  if (pixelCount <= 0) return 0
  const tolerance = clamp(tolerancePercent, 0, 100)
  const maximum = chroma ? 180 : 441.67
  const threshold = (tolerance / 100) * maximum
  const span = Math.max(1, threshold * 0.25)
  let removed = 0
  for (let index = 0; index < pixelCount; index += 1) {
    const offset = index * 4
    const red = data[offset] ?? 0
    const green = data[offset + 1] ?? 0
    const blue = data[offset + 2] ?? 0
    const distance = keyedDistance(red, green, blue, key, chroma)
    if (distance <= threshold) {
      data[offset + 3] = 0
      removed += 1
    } else if (distance <= threshold + span) {
      const alpha = Math.round(((distance - threshold) / span) * 255)
      data[offset + 3] = Math.min(data[offset + 3] ?? 255, alpha)
    }
  }
  return removed
}

export interface TransparentBounds {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export const trimTransparentBounds = (
  data: Uint8ClampedArray,
  width: number,
  height: number,
): TransparentBounds | undefined => {
  if (width <= 0 || height <= 0) return undefined
  let left = width
  let top = height
  let right = -1
  let bottom = -1
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const alpha = data[(y * width + x) * 4 + 3] ?? 0
      if (alpha === 0) continue
      if (x < left) left = x
      if (x > right) right = x
      if (y < top) top = y
      if (y > bottom) bottom = y
    }
  }
  if (right < left || bottom < top) return undefined
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 }
}

const lift = async (
  input: {
    readonly files: ReadonlyArray<File>
    readonly values: BackgroundValues
    readonly presetSlug: string
  },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = input.files[0]
  if (file === undefined) throw new ImageInputError("Choose an image with a plain background.")
  requireImageFile(file)
  const mode = input.values.mode
  const tolerance = clamp(input.values.tolerance, 0, 100)
  const color = normalizeHexColor(input.values.color, DEFAULT_COLOR)
  const key = parseHexColor(color) ?? { r: 0, g: 255, b: 0 }
  abortIfNeeded(signal)
  progress(10, "Reading image")
  const decoded = await decodeImage(file)
  try {
    if (decoded.width * decoded.height > MAX_PIXELS) {
      throw new ImageInputError(
        "That image is very large for background lift. Resize it below 24 megapixels first.",
      )
    }
    abortIfNeeded(signal)
    progress(35, "Finding the background")
    const canvas = canvasFromImage(decoded, decoded.width, decoded.height)
    const context = context2d(canvas, true)
    const imageData = context.getImageData(0, 0, decoded.width, decoded.height)
    const removed =
      mode === "flood"
        ? liftBackgroundPixels(imageData.data, decoded.width, decoded.height, tolerance)
        : removeKeyedPixels(
            imageData.data,
            decoded.width,
            decoded.height,
            key,
            tolerance,
            mode === "chroma",
          )
    if (removed === 0) {
      throw new ImageInputError(
        mode === "flood"
          ? "No background pixels matched. Raise the tolerance or try an image with a plain, high-contrast background."
          : `No pixels matched ${color}. Raise the tolerance or choose the background colour with the colour picker.`,
      )
    }
    context.putImageData(imageData, 0, 0)
    let outputCanvas = canvas
    let trimmed: TransparentBounds | undefined
    if (mode !== "flood" && input.values.trim) {
      const bounds = trimTransparentBounds(imageData.data, decoded.width, decoded.height)
      if (bounds === undefined) {
        throw new ImageInputError(
          "Every pixel matched the key colour, so there is nothing left to trim. Lower the tolerance and try again.",
        )
      }
      const cropped = createCanvas(bounds.width, bounds.height)
      const croppedContext = context2d(cropped)
      croppedContext.drawImage(
        canvas,
        bounds.x,
        bounds.y,
        bounds.width,
        bounds.height,
        0,
        0,
        bounds.width,
        bounds.height,
      )
      outputCanvas = cropped
      trimmed = bounds
    }
    abortIfNeeded(signal)
    progress(75, "Writing transparent PNG")
    const blob = await canvasBlob(outputCanvas, "image/png")
    const suffix =
      input.presetSlug === "green-screen-remover"
        ? "-no-green"
        : input.presetSlug === "remove-white-background"
          ? "-no-white"
          : input.presetSlug === "signature-extractor"
            ? "-signature"
            : "-transparent"
    const name = withSuffix(file.name, suffix, "png")
    const pixelCount = decoded.width * decoded.height
    const share = (removed / pixelCount) * 100
    progress(100, "Done")
    const primaryText =
      mode === "flood"
        ? `Lifted ${percentLabel(share)} of the pixels from the corners at ${Math.round(tolerance)}% tolerance. Saved with a transparent background.`
        : `Removed ${percentLabel(share)} of the pixels near ${color} at ${Math.round(tolerance)}% tolerance. Saved with a transparent background.${trimmed === undefined ? "" : ` Trimmed to ${trimmed.width} × ${trimmed.height}.`}`
    return {
      blocks: [
        B.file(name, "image/png", new File([blob], name, { type: "image/png" })),
        B.stats(
          mode === "flood"
            ? [
                ["Lifted", percentLabel(share)],
                ["Tolerance", `${Math.round(tolerance)}%`],
                ["Size", `${decoded.width} × ${decoded.height}`],
              ]
            : [
                ["Removed", percentLabel(share)],
                ["Tolerance", `${Math.round(tolerance)}%`],
                ["Key", color],
                ["Size", `${decoded.width} × ${decoded.height}`],
                ...(trimmed === undefined
                  ? []
                  : [["Output", `${trimmed.width} × ${trimmed.height}`] as const]),
              ],
        ),
      ],
      primaryText,
    }
  } finally {
    decoded.close()
  }
}

/**
 * The flood fill reads a canvas, so the port runs on the main thread. The
 * frozen corner seeding, threshold, boundary fade and 24 MP guard are kept.
 */
export default defineJob(meta, {
  runsIn: "main",
  inspect: inspectImageDimensions,
  run: (input, ctx) =>
    catchImageInput(ctx.signal, "Could not lift this background", async () =>
      lift(input, ctx.progress, ctx.signal),
    ),
})
