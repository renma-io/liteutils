import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  abortIfNeeded,
  canvasFromImage,
  catchImageInput,
  clamp,
  context2d,
  decodeImage,
  ImageInputError,
  inspectImageDimensions,
  percentLabel,
  requireImageFile,
} from "../_shared/image.ts"

type PaletteValues = ValuesOf<typeof meta.fields>

export interface PaletteSwatch {
  readonly hex: string
  readonly rgb: string
  readonly hsl: string
  readonly share: number
  readonly count: number
  readonly variable: string
}

interface ColorBucket {
  count: number
  r: number
  g: number
  b: number
}

const hexOf = (red: number, green: number, blue: number): string =>
  `#${[red, green, blue]
    .map((channel) => channel.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`

/** The swatch values designers paste into a design token file. */
export const hslOf = (red: number, green: number, blue: number): string => {
  const r = red / 255
  const g = green / 255
  const b = blue / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const lightness = (max + min) / 2
  if (max === min) return `hsl(0, 0%, ${Math.round(lightness * 100)}%)`
  const delta = max - min
  const saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / Math.max(0.0001, max + min)
  let hue: number
  if (max === r) hue = (g - b) / delta + (g < b ? 6 : 0)
  else if (max === g) hue = (b - r) / delta + 2
  else hue = (r - g) / delta + 4
  return `hsl(${Math.round((hue / 6) * 360)}, ${Math.round(saturation * 100)}%, ${Math.round(
    lightness * 100,
  )}%)`
}

/**
 * The frozen bucket-and-threshold selection. Pixels below half alpha are
 * ignored; the largest 4-bit color buckets are picked with progressively
 * smaller separation thresholds until the requested count is filled.
 */
export const paletteFromPixels = (
  data: Uint8ClampedArray,
  requested: number,
): { readonly swatches: ReadonlyArray<PaletteSwatch>; readonly total: number } => {
  const limit = clamp(Math.round(requested), 2, 6)
  const buckets = new Map<number, ColorBucket>()
  let total = 0
  for (let index = 0; index < data.length; index += 4) {
    const alpha = data[index + 3] ?? 0
    if (alpha < 128) continue
    const red = data[index] ?? 0
    const green = data[index + 1] ?? 0
    const blue = data[index + 2] ?? 0
    const key = ((red >> 4) << 8) | ((green >> 4) << 4) | (blue >> 4)
    const bucket = buckets.get(key)
    if (bucket === undefined) {
      buckets.set(key, { count: 1, r: red, g: green, b: blue })
    } else {
      bucket.count += 1
      bucket.r += red
      bucket.g += green
      bucket.b += blue
    }
    total += 1
  }
  if (total === 0) return { swatches: [], total }
  const candidates = [...buckets.values()]
    .map((bucket) => ({
      count: bucket.count,
      r: Math.round(bucket.r / bucket.count),
      g: Math.round(bucket.g / bucket.count),
      b: Math.round(bucket.b / bucket.count),
    }))
    .sort((left, right) => right.count - left.count)
  const selected: typeof candidates = []
  const thresholds = [60 ** 2, 42 ** 2, 28 ** 2, 16 ** 2, 0]
  for (const threshold of thresholds) {
    for (const candidate of candidates) {
      if (selected.length >= limit) break
      if (selected.some((color) => color === candidate)) continue
      const distinct = selected.every((color) => {
        const dr = color.r - candidate.r
        const dg = color.g - candidate.g
        const db = color.b - candidate.b
        return dr * dr + dg * dg + db * db >= threshold
      })
      if (distinct) selected.push(candidate)
    }
    if (selected.length >= limit) break
  }
  const swatches = selected.slice(0, limit).map((color, index) => ({
    hex: hexOf(color.r, color.g, color.b),
    rgb: `rgb(${color.r}, ${color.g}, ${color.b})`,
    hsl: hslOf(color.r, color.g, color.b),
    share: (color.count / total) * 100,
    count: color.count,
    variable: `--palette-${index + 1}`,
  }))
  return { swatches, total }
}

export const paletteCss = (swatches: ReadonlyArray<PaletteSwatch>): string =>
  [":root {", ...swatches.map((swatch) => `  ${swatch.variable}: ${swatch.hex};`), "}"].join("\n")

const pullPalette = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: PaletteValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = input.files[0]
  if (file === undefined) throw new ImageInputError("Choose an image to pull a palette from.")
  requireImageFile(file)
  const requested = Math.round(clamp(input.values.colors, 2, 6))
  abortIfNeeded(signal)
  progress(10, "Reading image")
  const decoded = await decodeImage(file)
  try {
    abortIfNeeded(signal)
    progress(40, "Sampling colors")
    const scale = Math.min(1, 200 / Math.max(decoded.width, decoded.height))
    const width = Math.max(1, Math.round(decoded.width * scale))
    const height = Math.max(1, Math.round(decoded.height * scale))
    const canvas = canvasFromImage(decoded, width, height)
    const data = context2d(canvas, true).getImageData(0, 0, width, height).data
    const palette = paletteFromPixels(data, requested)
    if (palette.total === 0) {
      throw new ImageInputError("That image is fully transparent, so there is no palette to pull.")
    }
    const css = paletteCss(palette.swatches)
    abortIfNeeded(signal)
    progress(100, "Done")
    return {
      blocks: [
        B.swatches(
          palette.swatches.map((swatch) => ({
            value: swatch.hex,
            label: `${swatch.hex} · ${percentLabel(swatch.share)}`,
          })),
        ),
        B.code("css", css, { fileName: "palette.css" }),
        ...(input.values.include === "table"
          ? [
              B.table(
                ["Color", "HEX", "RGB", "HSL", "Share"],
                palette.swatches.map((swatch) => [
                  swatch.variable.replace("--palette-", "Color "),
                  swatch.hex,
                  swatch.rgb,
                  swatch.hsl,
                  percentLabel(swatch.share),
                ]),
              ),
            ]
          : []),
      ],
      primaryText: css,
    }
  } finally {
    decoded.close()
  }
}

/**
 * Sampling uses a 200 px canvas, so the port runs on the main thread. The
 * frozen bucketing, threshold ladder and CSS variable names are preserved.
 */
export default defineJob(meta, {
  runsIn: "main",
  inspect: inspectImageDimensions,
  run: (input, ctx) =>
    catchImageInput(ctx.signal, "Could not pull a palette", async () =>
      pullPalette(input, ctx.progress, ctx.signal),
    ),
})
