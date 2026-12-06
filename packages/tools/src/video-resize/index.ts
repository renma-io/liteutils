import { B, defineJob, fmt, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { catchMediaInput, clamp, requireVideo, timecode } from "../_shared/media.ts"
import { evenDimension, outputFormatFor, recordClip, videoSummary } from "../_shared/video.ts"

type VideoResizeValues = ValuesOf<typeof meta.fields>

const resizeVideo = async (
  input: {
    readonly files: ReadonlyArray<File>
    readonly values: VideoResizeValues
  },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = requireVideo(input.files, "Choose a video to resize.")
  const width = evenDimension(clamp(input.values.width, 16, 3840))
  const height = evenDimension(clamp(input.values.height, 16, 2160))
  const format = outputFormatFor(file)
  const clip = await recordClip(file, {
    start: 0,
    end: 0,
    width,
    height,
    fps: input.values.fps,
    quality: input.values.quality,
    format,
    audio: true,
    suffix: `-${width}x${height}`,
    signal,
    progress,
  })

  return {
    blocks: [
      B.file(clip.file.name, clip.file.type || "video/webm", clip.file),
      B.stats([
        ["Source", `${file.name} · ${fmt.bytes(file.size)}`],
        ["Size", `${width} × ${height} px`],
        [
          "Range",
          `${timecode(clip.start)} – ${timecode(clip.end)} · ${clip.duration.toFixed(1)} s`,
        ],
        ["Output", `${clip.file.name} · ${fmt.bytes(clip.file.size)}`],
      ]),
    ],
    primaryText: videoSummary("Resized", file, clip, `New frame size: ${width} × ${height} px.`),
  }
}

/**
 * Canvas scaling and the browser recorder run in real time on the main thread;
 * `recordClip` owns the teardown for tracks, the recorder and the source URL.
 */
export default defineJob(meta, {
  runsIn: "main",
  run: (input, ctx) =>
    catchMediaInput(ctx.signal, "Could not resize this video", async () =>
      resizeVideo(input, ctx.progress, ctx.signal),
    ),
})
