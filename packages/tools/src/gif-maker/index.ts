import { B, defineJob, fmt, type Result } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { encodeGif, type GifFrame } from "./gif.ts"
import {
  abortIfNeeded,
  catchImageInput,
  context2d,
  createCanvas,
  decodeImage,
  formatBytes,
  guardCanvas,
  imageInputError,
  inspectImageDimensions,
  normalizeHexColor,
  requireImageFile,
} from "../_shared/image.ts"

const MAX_FRAMES = 200
const MAX_GIF_PIXELS = 4_000_000

const gifName = (value: string, fallback: string): string => {
  const cleaned = value
    .trim()
    .replace(/[/\\]+/gu, "-")
    .replace(/\s+/gu, "-")
  const candidate = cleaned.length > 0 ? cleaned : fallback
  return /\.gif$/iu.test(candidate) ? candidate : `${candidate}.gif`
}

const drawFrame = (
  image: Awaited<ReturnType<typeof decodeImage>>,
  values: {
    readonly width: number
    readonly height: number
    readonly fit: "contain" | "cover" | "stretch"
    readonly background: string
  },
): GifFrame => {
  const canvas = createCanvas(values.width, values.height)
  const context = context2d(canvas, true)
  context.fillStyle = normalizeHexColor(values.background, "#FFFFFF")
  context.fillRect(0, 0, values.width, values.height)
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = "high"
  if (values.fit === "stretch") {
    context.drawImage(image.source, 0, 0, values.width, values.height)
  } else {
    const scale =
      values.fit === "cover"
        ? Math.max(values.width / image.width, values.height / image.height)
        : Math.min(values.width / image.width, values.height / image.height)
    const drawWidth = Math.max(1, Math.round(image.width * scale))
    const drawHeight = Math.max(1, Math.round(image.height * scale))
    context.drawImage(
      image.source,
      Math.round((values.width - drawWidth) / 2),
      Math.round((values.height - drawHeight) / 2),
      drawWidth,
      drawHeight,
    )
  }
  const data = context.getImageData(0, 0, values.width, values.height)
  return { data: data.data, width: values.width, height: values.height }
}

const makeGif = async (
  input: {
    readonly files: ReadonlyArray<File>
    readonly values: {
      readonly width: number
      readonly height: number
      readonly fit: "contain" | "cover" | "stretch"
      readonly background: string
      readonly frameDuration: number
      readonly maxColors: string
      readonly loop: boolean
      readonly outputName: string
    }
  },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  if (input.files.length === 0) {
    imageInputError("Choose at least one image to turn into a GIF.")
  }
  if (input.files.length > MAX_FRAMES) {
    imageInputError(
      `That is ${input.files.length} images. A GIF here holds at most ${MAX_FRAMES} frames; remove some and try again.`,
    )
  }
  const width = Math.round(input.values.width)
  const height = Math.round(input.values.height)
  guardCanvas(width, height)
  if (width * height > MAX_GIF_PIXELS) {
    imageInputError(
      `A ${width} × ${height} frame is ${(width * height).toLocaleString("en-US")} pixels. Keep the frame below ${MAX_GIF_PIXELS.toLocaleString("en-US")} pixels.`,
    )
  }
  const frames: Array<GifFrame> = []
  for (const [index, file] of input.files.entries()) {
    abortIfNeeded(signal)
    requireImageFile(file)
    progress(
      Math.round((index / input.files.length) * 88),
      `Drawing frame ${index + 1} of ${input.files.length}`,
    )
    const decoded = await decodeImage(file)
    try {
      frames.push(drawFrame(decoded, { ...input.values, width, height }))
    } finally {
      decoded.close()
    }
  }
  abortIfNeeded(signal)
  progress(90, "Encoding the GIF")
  const bytes = await encodeGif(frames, {
    delayMs: input.values.frameDuration * 1000,
    loop: input.values.loop,
    maxColors: Number.parseInt(input.values.maxColors, 10),
  })
  const name = gifName(input.values.outputName, "animation.gif")
  const output = new File([Uint8Array.from(bytes)], name, { type: "image/gif" })
  const totalPixels = width * height * frames.length
  progress(100, "Done")
  return {
    primaryText: [
      `Made ${name} from ${frames.length} image${frames.length === 1 ? "" : "s"}.`,
      `${width} × ${height} px · ${fmt.duration(frames.length * input.values.frameDuration)} total · ${input.values.loop ? "loops forever" : "plays once"} · ${fmt.bytes(output.size)}`,
    ].join("\n"),
    blocks: [
      B.file(name, "image/gif", output),
      B.stats([
        ["Frames", String(frames.length)],
        ["Frame size", `${width} × ${height} px`],
        ["Hold", `${input.values.frameDuration} s per frame`],
        ["Playback", input.values.loop ? "Loops forever" : "Plays once"],
        ["Palette", `${input.values.maxColors} colours`],
        ["Output", `${name} · ${formatBytes(output.size)}`],
      ]),
      B.notice(
        "info",
        input.values.fit === "contain"
          ? "Images are fitted inside the frame."
          : input.values.fit === "cover"
            ? "Images fill the frame and may be cropped."
            : "Images are stretched to the frame.",
        `GIF has no per-frame alpha here. ${totalPixels > 20_000_000 ? "Large frame counts make a large file; reducing the frame size or palette is the quickest saving." : "Keep the original images if you need a lossless copy."}`,
      ),
    ],
  }
}

/** Image decoding and canvas drawing are browser-only, so this job runs on the main thread. */
export default defineJob(meta, {
  runsIn: "main",
  inspect: inspectImageDimensions,
  run: (input, ctx) =>
    catchImageInput(ctx.signal, "Could not make this GIF", async () =>
      makeGif(input, ctx.progress, ctx.signal),
    ),
})
