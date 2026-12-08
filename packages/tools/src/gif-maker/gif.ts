import { loadGifenc } from "../_shared/video.ts"

/**
 * The pixel half of the GIF job, kept separate so the encoder can be tested
 * without a canvas. Every frame must already have the same dimensions.
 */

export interface GifFrame {
  readonly data: Uint8ClampedArray
  readonly width: number
  readonly height: number
}

export interface GifOptions {
  readonly delayMs: number
  readonly loop: boolean
  readonly maxColors: number
}

export class GifFrameError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "GifFrameError"
  }
}

export const encodeGif = async (
  frames: ReadonlyArray<GifFrame>,
  options: GifOptions,
): Promise<Uint8Array> => {
  if (frames.length === 0) throw new GifFrameError("There are no frames to encode.")
  const width = frames[0]?.width ?? 0
  const height = frames[0]?.height ?? 0
  if (width < 1 || height < 1) throw new GifFrameError("The frame has no drawable area.")
  for (const [index, frame] of frames.entries()) {
    if (frame.width !== width || frame.height !== height) {
      throw new GifFrameError(`Frame ${index + 1} has a different size from the first frame.`)
    }
    if (frame.data.length !== width * height * 4) {
      throw new GifFrameError(`Frame ${index + 1} has an incomplete pixel buffer.`)
    }
  }
  if (!Number.isFinite(options.delayMs) || options.delayMs <= 0) {
    throw new GifFrameError("The frame delay must be above zero.")
  }
  const colors = Math.min(256, Math.max(2, Math.round(options.maxColors)))
  const gifenc = await loadGifenc()
  const gif = gifenc.GIFEncoder({ initialCapacity: width * height, auto: true })
  const delay = Math.max(1, Math.round(options.delayMs))
  for (const frame of frames) {
    const palette = gifenc.quantize(frame.data, colors, { format: "rgb565" })
    const indexed = gifenc.applyPalette(frame.data, palette, "rgb565")
    gif.writeFrame(indexed, width, height, {
      palette,
      delay,
      repeat: options.loop ? 0 : -1,
    })
  }
  gif.finish()
  return gif.bytes()
}
