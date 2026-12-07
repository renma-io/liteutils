import { B, defineJob, fmt, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  abortIfNeeded,
  catchImageInput,
  context2d,
  createCanvas,
  encodeCanvas,
  guardCanvas,
} from "../_shared/image.ts"
import { PATTERN_KINDS, renderTexture, type PatternKind } from "./texture.ts"

type PatternValues = ValuesOf<typeof meta.fields>

const NAME_BY_SLUG: Readonly<Record<string, string>> = {
  "background-generator": "background.png",
  "mesh-gradient-generator": "mesh-gradient.png",
  "noise-texture-generator": "noise-texture.png",
  "pattern-generator": "pattern.png",
}

const LABEL_BY_KIND: Readonly<Record<PatternKind, string>> = {
  background: "gradient background",
  mesh: "mesh gradient",
  noise: "noise texture",
  pattern: "geometric pattern",
}

const kindOf = (value: string): PatternKind =>
  PATTERN_KINDS.find((kind) => kind === value) ?? "background"

const generate = async (
  values: PatternValues,
  slug: string,
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const width = Math.round(Math.min(4000, Math.max(16, values.width)))
  const height = Math.round(Math.min(4000, Math.max(16, values.height)))
  guardCanvas(width, height)
  progress(10, "Preparing the texture")
  abortIfNeeded(signal)
  const pixels = renderTexture({
    kind: kindOf(values.kind),
    shape: values.shape,
    width,
    height,
    color1: values.color1,
    color2: values.color2,
    color3: values.color3,
    scale: Math.min(100, Math.max(1, values.scale)),
    angle: Math.min(360, Math.max(0, values.angle)),
    seed: Math.round(values.seed),
  })
  abortIfNeeded(signal)
  progress(65, "Painting the canvas")
  const canvas = createCanvas(width, height)
  const context = context2d(canvas)
  const image = context.createImageData(width, height)
  image.data.set(pixels)
  context.putImageData(image, 0, 0)
  progress(85, "Encoding PNG")
  const encoded = await encodeCanvas(canvas, "png")
  const name = NAME_BY_SLUG[slug] ?? `${kindOf(values.kind)}.png`
  const file = new File([encoded.blob], name, { type: encoded.mime })
  progress(100, "Done")
  const kind = kindOf(values.kind)
  const label = LABEL_BY_KIND[kind]
  return {
    primaryText: `Generated a ${width} × ${height} ${label} at seed ${Math.round(values.seed)}. Output ${name} · ${fmt.bytes(file.size)}.`,
    blocks: [
      B.file(name, encoded.mime, file),
      B.stats([
        ["Style", label],
        ["Size", `${width} × ${height} px`],
        ["Colors", `${values.color1} · ${values.color2} · ${values.color3}`],
        ["Scale", String(Math.round(values.scale))],
        ["Seed", String(Math.round(values.seed))],
        ["Output", `${name} · ${fmt.bytes(file.size)}`],
      ]),
    ],
  }
}

/**
 * The per-pixel texture math is pure; this job only paints its RGBA buffer on
 * a canvas and encodes the PNG on the main thread.
 */
export default defineJob(meta, {
  runsIn: "main",
  run: (input, ctx) =>
    catchImageInput(ctx.signal, "Could not generate this image", async () => {
      ctx.progress(2, "Reading the fields")
      return generate(input.values, input.presetSlug, ctx.progress, ctx.signal)
    }),
})
