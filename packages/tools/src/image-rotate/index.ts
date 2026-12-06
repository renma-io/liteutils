import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  abortIfNeeded,
  catchImageInput,
  context2d,
  createCanvas,
  decodeImage,
  encodeCanvas,
  formatForFile,
  guardCanvas,
  ImageInputError,
  inspectImageDimensions,
  requireImageFile,
  withSuffix,
} from "../_shared/image.ts"

type RotateValues = ValuesOf<typeof meta.fields>

/** Normalize a turn to the 0–359° label the frozen page printed. */
export const normalizedAngle = (angle: number): number => ((angle % 360) + 360) % 360

/** The bounding box of the rotated image, rounded like the frozen canvas. */
export const rotatedDimensions = (
  width: number,
  height: number,
  angle: number,
): { readonly width: number; readonly height: number } => {
  const radians = (angle * Math.PI) / 180
  const cos = Math.abs(Math.cos(radians))
  const sin = Math.abs(Math.sin(radians))
  return {
    width: Math.max(1, Math.round(width * cos + height * sin)),
    height: Math.max(1, Math.round(width * sin + height * cos)),
  }
}

export const rotationSuffix = (
  angle: number,
  flipHorizontal: boolean,
  flipVertical: boolean,
): string =>
  [
    `-rot${Math.round(normalizedAngle(angle))}`,
    flipHorizontal ? "-flipx" : "",
    flipVertical ? "-flipy" : "",
  ].join("")

const rotate = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: RotateValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = input.files[0]
  if (file === undefined) throw new ImageInputError("Choose an image to rotate.")
  requireImageFile(file)
  const { angle, flipHorizontal, flipVertical } = input.values
  if (!Number.isFinite(angle)) throw new ImageInputError("Enter a rotation angle in degrees.")
  abortIfNeeded(signal)
  progress(10, "Reading image")
  const decoded = await decodeImage(file)
  try {
    const radians = (angle * Math.PI) / 180
    const size = rotatedDimensions(decoded.width, decoded.height, angle)
    guardCanvas(size.width, size.height)
    abortIfNeeded(signal)
    progress(45, "Drawing rotation")
    const canvas = createCanvas(size.width, size.height)
    const context = context2d(canvas)
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = "high"
    context.translate(size.width / 2, size.height / 2)
    context.rotate(radians)
    context.scale(flipHorizontal ? -1 : 1, flipVertical ? -1 : 1)
    context.drawImage(
      decoded.source,
      -decoded.width / 2,
      -decoded.height / 2,
      decoded.width,
      decoded.height,
    )
    abortIfNeeded(signal)
    progress(80, "Encoding image")
    const encoded = await encodeCanvas(canvas, formatForFile(file), 0.92)
    const suffix = rotationSuffix(angle, flipHorizontal, flipVertical)
    const name = withSuffix(file.name, suffix, encoded.extension)
    const normalized = normalizedAngle(angle)
    const flips = [
      flipHorizontal ? "flipped horizontally" : "",
      flipVertical ? "flipped vertically" : "",
    ].filter((part) => part.length > 0)
    progress(100, "Done")
    return {
      blocks: [
        B.file(name, encoded.mime, new File([encoded.blob], name, { type: encoded.mime })),
        B.stats([
          ["Turn", `${Math.round(normalized)}° clockwise`],
          ["Size", `${decoded.width} × ${decoded.height} → ${size.width} × ${size.height}`],
          ["Flips", flips.length > 0 ? flips.join(" + ") : "none"],
        ]),
      ],
      primaryText: `Rotated ${file.name} ${Math.round(normalized)}° clockwise${flips.length > 0 ? ` and ${flips.join(" and ")}` : ""}. ${decoded.width}×${decoded.height} → ${size.width}×${size.height}.`,
    }
  } finally {
    decoded.close()
  }
}

/**
 * Canvas rotation runs on the main thread because the decoder is the DOM's.
 * The frozen geometry, flip order and suffix are kept exactly.
 */
export default defineJob(meta, {
  runsIn: "main",
  inspect: inspectImageDimensions,
  run: (input, ctx) =>
    catchImageInput(ctx.signal, "Could not rotate this image", async () =>
      rotate(input, ctx.progress, ctx.signal),
    ),
})
