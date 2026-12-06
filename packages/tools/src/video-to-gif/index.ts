import { B, defineJob, fmt, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  abortIfNeeded,
  catchMediaInput,
  context2d,
  createCanvas,
  mediaBytesFile,
  mediaInputError,
  requireVideo,
  resolveRange,
  timecode,
  withSuffix,
} from "../_shared/media.ts"
import {
  drawVideoFrame,
  evenDimension,
  guardVideoSize,
  loadGifenc,
  loadVideo,
  seekVideo,
} from "../_shared/video.ts"

type VideoToGifValues = ValuesOf<typeof meta.fields>

const MAX_GIF_FRAMES = 300

const makeGif = async (
  input: {
    readonly files: ReadonlyArray<File>
    readonly values: VideoToGifValues
  },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = requireVideo(input.files, "Choose a short video to turn into a GIF.")
  progress(3, "Reading video")
  const loaded = await loadVideo(file, signal)
  try {
    const range = resolveRange(loaded.duration, input.values.start, input.values.end)
    const span = range.end - range.start
    const fps = Math.min(30, Math.max(1, Math.round(input.values.fps)))
    const requestedWidth = Math.min(1280, Math.max(32, Math.round(input.values.width)))
    const maxWidthForHeight = Math.max(
      32,
      Math.floor((2160 * loaded.width) / Math.max(1, loaded.height)),
    )
    const width = evenDimension(Math.min(requestedWidth, maxWidthForHeight))
    const height = evenDimension((width * loaded.height) / Math.max(1, loaded.width))
    guardVideoSize(width, height)
    const frameCount = Math.max(1, Math.ceil(span * fps))
    if (frameCount > MAX_GIF_FRAMES) {
      return mediaInputError(
        `That would be ${frameCount} GIF frames. Shorten the clip or lower the frame rate; this tool tops out at ${MAX_GIF_FRAMES}.`,
      )
    }

    const canvas = createCanvas(width, height)
    const context = context2d(canvas, true)
    const gifenc = await loadGifenc()
    const gif = gifenc.GIFEncoder({ initialCapacity: width * height, auto: true })
    const delay = Math.round(1000 / fps)

    for (let index = 0; index < frameCount; index += 1) {
      abortIfNeeded(signal)
      progress(
        8 + Math.round((index / frameCount) * 78),
        `Drawing frame ${index + 1} of ${frameCount}`,
      )
      const time = Math.min(range.end - 0.001, range.start + index / fps)
      await seekVideo(loaded.video, time, signal)
      drawVideoFrame(context, loaded.video, width, height)
      const data = context.getImageData(0, 0, width, height)
      const palette = gifenc.quantize(data.data, 256, { format: "rgb565" })
      const indexed = gifenc.applyPalette(data.data, palette, "rgb565")
      gif.writeFrame(indexed, width, height, {
        palette,
        delay,
        repeat: input.values.loop ? 0 : -1,
      })
    }
    progress(90, "Finishing the GIF")
    gif.finish()
    const bytes = gif.bytes()
    const output = mediaBytesFile(withSuffix(file.name, "", "gif"), "image/gif", bytes)
    progress(100, "Done")

    return {
      blocks: [
        B.file(output.name, "image/gif", output),
        B.stats([
          ["Source", `${file.name} · ${fmt.bytes(file.size)}`],
          ["Range", `${timecode(range.start)} – ${timecode(range.end)} · ${span.toFixed(1)} s`],
          ["Frames", `${frameCount} at ${fps} fps`],
          ["Size", `${width} × ${height} px`],
          ["Playback", input.values.loop ? "Loops forever" : "Plays once"],
          ["Output", `${output.name} · ${fmt.bytes(output.size)}`],
        ]),
      ],
      primaryText: [
        `Turned ${file.name} into an animated GIF`,
        `Range: ${timecode(range.start)} – ${timecode(range.end)} (${span.toFixed(1)} s) · ${fps} fps · ${frameCount} frames`,
        `Size: ${width} × ${height} px · ${input.values.loop ? "loops forever" : "plays once"}`,
        `Output: ${output.name} (${fmt.bytes(output.size)})`,
        "GIF has a 256-color palette. Shorten the clip or reduce the width if the file is too large.",
      ].join("\n"),
    }
  } finally {
    loaded.close()
  }
}

/** `<video>` seeking, canvas frames and gifenc stay on the main thread. */
export default defineJob(meta, {
  runsIn: "main",
  run: (input, ctx) =>
    catchMediaInput(ctx.signal, "Could not make this GIF", async () =>
      makeGif(input, ctx.progress, ctx.signal),
    ),
})
