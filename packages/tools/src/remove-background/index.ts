import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  abortIfNeeded,
  canvasBlob,
  canvasFromImage,
  catchImageInput,
  clamp,
  context2d,
  decodeImage,
  ImageInputError,
  type ImageRgb,
  inspectImageDimensions,
  nearestSeedDistance,
  percentLabel,
  requireImageFile,
  withSuffix,
} from "../_shared/image.ts"

type BackgroundValues = ValuesOf<typeof meta.fields>

const MAX_PIXELS = 24_000_000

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

const lift = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: BackgroundValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = input.files[0]
  if (file === undefined) throw new ImageInputError("Choose an image with a plain background.")
  requireImageFile(file)
  const tolerance = clamp(input.values.tolerance, 0, 100)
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
    const removed = liftBackgroundPixels(imageData.data, decoded.width, decoded.height, tolerance)
    if (removed === 0) {
      throw new ImageInputError(
        "No background pixels matched. Raise the tolerance or try an image with a plain, high-contrast background.",
      )
    }
    abortIfNeeded(signal)
    progress(75, "Writing transparent PNG")
    context.putImageData(imageData, 0, 0)
    const blob = await canvasBlob(canvas, "image/png")
    const name = withSuffix(file.name, "-transparent", "png")
    const pixelCount = decoded.width * decoded.height
    const share = (removed / pixelCount) * 100
    progress(100, "Done")
    return {
      blocks: [
        B.file(name, "image/png", new File([blob], name, { type: "image/png" })),
        B.stats([
          ["Lifted", percentLabel(share)],
          ["Tolerance", `${Math.round(tolerance)}%`],
          ["Size", `${decoded.width} × ${decoded.height}`],
        ]),
      ],
      primaryText: `Lifted ${percentLabel(share)} of the pixels from the corners at ${Math.round(tolerance)}% tolerance. Saved with a transparent background.`,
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
