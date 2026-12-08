import { B, defineJob, fmt, type Result, type ValuesOf } from "@liteutils/toolkit"
import {
  abortIfNeeded,
  catchMediaInput,
  clamp,
  context2d,
  createCanvas,
  mediaInputError,
  requireVideo,
  timecode,
} from "../_shared/media.ts"
import { canvasBlob } from "../_shared/image.ts"
import {
  drawVideoFrame,
  evenDimension,
  guardVideoSize,
  loadVideo,
  seekVideo,
} from "../_shared/video.ts"
import { meta } from "./meta.ts"
import { extensionFor, frameName, frameTimes, mimeFor, sheetLayout, sheetName } from "./schedule.ts"

type FrameValues = ValuesOf<typeof meta.fields>

const extractFrames = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: FrameValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = requireVideo(input.files, "Choose a video to take frames from.")
  progress(3, "Reading video")
  const loaded = await loadVideo(file, signal)
  try {
    const times = frameTimes(loaded.duration, {
      start: input.values.start,
      interval: input.values.interval,
      count: input.values.count,
    })
    if (times.length === 0) {
      return mediaInputError(
        "The start time is past the end of this video. Choose an earlier start or a shorter interval.",
      )
    }
    const width = evenDimension(clamp(input.values.width, 32, 1920))
    const height = evenDimension((width * loaded.height) / Math.max(1, loaded.width))
    guardVideoSize(width, height)
    const format = input.values.format
    const mime = mimeFor(format)
    const background = input.values.background

    if (input.values.focus === "sheet") {
      const layout = sheetLayout(times.length, input.values.columns, width, height)
      guardVideoSize(layout.width, layout.height)
      const canvas = createCanvas(layout.width, layout.height)
      const context = context2d(canvas)
      context.fillStyle = background
      context.fillRect(0, 0, layout.width, layout.height)
      for (const [index, time] of times.entries()) {
        abortIfNeeded(signal)
        progress(8 + Math.round((index / times.length) * 76), `Taking frame ${index + 1}`)
        await seekVideo(loaded.video, time, signal)
        const column = index % layout.columns
        const row = Math.floor(index / layout.columns)
        if (loaded.video.readyState >= 2) {
          context.drawImage(loaded.video, column * width, row * height, width, height)
        }
      }
      progress(90, "Writing contact sheet")
      const blob = await canvasBlob(canvas, mime, input.values.quality / 100)
      const name = sheetName(file.name, format)
      const output = new File([blob], name, { type: mime })
      progress(100, "Done")
      return {
        blocks: [
          B.file(name, mime, output),
          B.stats([
            ["Source", `${file.name} · ${fmt.bytes(file.size)}`],
            ["Duration", timecode(loaded.duration)],
            ["Grid", `${layout.columns} × ${layout.rows} · ${times.length} frames`],
            ["Output", `${layout.width} × ${layout.height} px · ${fmt.bytes(output.size)}`],
          ]),
        ],
        primaryText: `Built a ${layout.columns} × ${layout.rows} contact sheet from ${file.name} at ${layout.width} × ${layout.height} px.`,
      }
    }

    const canvas = createCanvas(width, height)
    const context = context2d(canvas)
    const blocks: Array<ReturnType<typeof B.file>> = []
    for (const [index, time] of times.entries()) {
      abortIfNeeded(signal)
      progress(
        8 + Math.round((index / times.length) * 76),
        `Taking frame ${index + 1} of ${times.length}`,
      )
      await seekVideo(loaded.video, time, signal)
      context.clearRect(0, 0, width, height)
      if (format === "jpeg") {
        context.fillStyle = "#FFFFFF"
        context.fillRect(0, 0, width, height)
      }
      drawVideoFrame(context, loaded.video, width, height)
      const blob = await canvasBlob(canvas, mime, input.values.quality / 100)
      const name = frameName(file.name, index, format)
      blocks.push(B.file(name, mime, new File([blob], name, { type: mime })))
    }
    progress(100, "Done")
    return {
      blocks: [
        ...blocks,
        B.stats([
          ["Source", `${file.name} · ${fmt.bytes(file.size)}`],
          ["Duration", timecode(loaded.duration)],
          ["Frames", String(times.length)],
          ["Timing", `${timecode(times[0] ?? 0)} … ${timecode(times.at(-1) ?? 0)}`],
          ["Size", `${width} × ${height} px`],
          ["Format", format.toUpperCase()],
        ]),
      ],
      primaryText: `Extracted ${times.length} ${format.toUpperCase()} frame${times.length === 1 ? "" : "s"} from ${file.name} at ${width} × ${height} px (${extensionFor(format)} files).`,
    }
  } finally {
    loaded.close()
  }
}

/** `<video>` seeking and canvas encoding are browser-only, so this job runs on the main thread. */
export default defineJob(meta, {
  runsIn: "main",
  run: (input, ctx) =>
    catchMediaInput(ctx.signal, "Could not take frames from this video", async () =>
      extractFrames(input, ctx.progress, ctx.signal),
    ),
})
