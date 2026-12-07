import { B, fmt, type Result, type ValuesOf } from "@liteutils/toolkit"
import { clamp, requireVideo, timecode } from "../_shared/media.ts"
import { outputFormatFor, recordClip, videoSummary } from "../_shared/video.ts"
import { meta } from "./meta.ts"

export type TrimValues = ValuesOf<typeof meta.fields>

/** The recorder only needs these four values. */
export interface TrimInput {
  readonly start: number
  readonly end: number
  readonly quality: string
  readonly fps: number
}

/** The end readout: 0 keeps the rest of the clip. */
export const effectiveEnd = (duration: number, end: number): number =>
  end === 0 ? duration : clamp(end, 0, duration)

export const trimReceipt = (
  file: File,
  clip: {
    readonly file: File
    readonly width: number
    readonly height: number
    readonly duration: number
    readonly start: number
    readonly end: number
  },
): string =>
  videoSummary(
    "Trimmed",
    file,
    clip,
    `Kept ${timecode(clip.start)} → ${timecode(clip.end)} (${clip.duration.toFixed(1)} s).`,
  )

export const trimVideoFile = async (
  file: File,
  values: TrimInput,
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  requireVideo([file], "Choose a video to trim.")
  const format = outputFormatFor(file)
  const clip = await recordClip(file, {
    start: values.start,
    end: values.end,
    width: 0,
    height: 0,
    fps: values.fps,
    quality: values.quality,
    format,
    audio: true,
    suffix: "-trim",
    signal,
    progress,
  })
  const text = trimReceipt(file, clip)
  return {
    blocks: [
      B.file(clip.file.name, clip.file.type || `video/${format}`, clip.file),
      B.stats([
        ["Source", `${file.name} · ${fmt.bytes(file.size)}`],
        [
          "Range",
          `${timecode(clip.start)} – ${timecode(clip.end)} · ${clip.duration.toFixed(1)} s`,
        ],
        ["Size", `${clip.width} × ${clip.height} px`],
        ["Output", `${clip.file.name} · ${fmt.bytes(clip.file.size)}`],
      ]),
    ],
    primaryText: text,
  }
}
