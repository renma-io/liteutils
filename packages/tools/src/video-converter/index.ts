import { B, defineJob, fmt, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { catchMediaInput, requireVideo, timecode } from "../_shared/media.ts"
import { recordClip, videoSummary } from "../_shared/video.ts"

type VideoConverterValues = ValuesOf<typeof meta.fields>

const convertVideo = async (
  input: {
    readonly files: ReadonlyArray<File>
    readonly values: VideoConverterValues
  },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = requireVideo(input.files, "Choose a video to convert.")
  const format = input.values.format
  const clip = await recordClip(file, {
    start: 0,
    end: 0,
    width: 0,
    height: 0,
    fps: input.values.fps,
    quality: input.values.quality,
    format,
    audio: true,
    suffix: "",
    signal,
    progress,
  })

  return {
    blocks: [
      B.file(clip.file.name, clip.file.type || `video/${format}`, clip.file),
      B.stats([
        ["Source", `${file.name} · ${fmt.bytes(file.size)}`],
        ["Format", format.toUpperCase()],
        [
          "Range",
          `${timecode(clip.start)} – ${timecode(clip.end)} · ${clip.duration.toFixed(1)} s`,
        ],
        ["Size", `${clip.width} × ${clip.height} px`],
        ["Output", `${clip.file.name} · ${fmt.bytes(clip.file.size)}`],
      ]),
    ],
    primaryText: videoSummary(
      "Converted",
      file,
      clip,
      `Re-encoded as ${format.toUpperCase()} with the browser's own encoder.`,
    ),
  }
}

/**
 * The browser recorder encodes in real time on the main thread; `recordClip`
 * stops the recorder, tracks, audio context and source URL in every path.
 */
export default defineJob(meta, {
  runsIn: "main",
  run: (input, ctx) =>
    catchMediaInput(ctx.signal, "Could not convert this video", async () =>
      convertVideo(input, ctx.progress, ctx.signal),
    ),
})
