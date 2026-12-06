import { B, defineJob, fmt, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { catchMediaInput, requireVideo, timecode } from "../_shared/media.ts"
import { outputFormatFor, recordClip, videoSummary } from "../_shared/video.ts"

type MuteVideoValues = ValuesOf<typeof meta.fields>

const muteVideo = async (
  input: {
    readonly files: ReadonlyArray<File>
    readonly values: MuteVideoValues
  },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = requireVideo(input.files, "Choose a video to mute.")
  const format = outputFormatFor(file)
  const clip = await recordClip(file, {
    start: 0,
    end: 0,
    width: 0,
    height: 0,
    fps: input.values.fps,
    quality: input.values.quality,
    format,
    audio: false,
    suffix: "-muted",
    signal,
    progress,
  })

  return {
    blocks: [
      B.file(clip.file.name, clip.file.type || "video/webm", clip.file),
      B.stats([
        ["Source", `${file.name} · ${fmt.bytes(file.size)}`],
        [
          "Range",
          `${timecode(clip.start)} – ${timecode(clip.end)} · ${clip.duration.toFixed(1)} s`,
        ],
        ["Size", `${clip.width} × ${clip.height} px`],
        ["Sound", "Removed"],
        ["Output", `${clip.file.name} · ${fmt.bytes(clip.file.size)}`],
      ]),
    ],
    primaryText: videoSummary("Muted", file, clip, "The audio track was left out of the new file."),
  }
}

/**
 * MediaRecorder captures canvas frames in real time, so this job stays on the
 * main thread; `recordClip` cleans up tracks, the recorder and the source URL.
 */
export default defineJob(meta, {
  runsIn: "main",
  run: (input, ctx) =>
    catchMediaInput(ctx.signal, "Could not mute this video", async () =>
      muteVideo(input, ctx.progress, ctx.signal),
    ),
})
