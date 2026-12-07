import { B, defineJob, fmt, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { catchMediaInput, requireVideo, timecode } from "../_shared/media.ts"
import {
  outputFormatFor,
  recordClip,
  videoSummary,
  type VideoFlip,
  type VideoRotation,
} from "../_shared/video.ts"

type VideoEditorValues = ValuesOf<typeof meta.fields>

const rotationOf = (value: string): VideoRotation => {
  if (value === "180") return 180
  if (value === "270") return 270
  return 90
}

const flipOf = (value: string): VideoFlip => {
  if (value === "horizontal" || value === "vertical") return value
  return "none"
}

const editVideo = async (
  input: {
    readonly files: ReadonlyArray<File>
    readonly values: VideoEditorValues
  },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = requireVideo(input.files, "Choose a video to edit.")
  const format = outputFormatFor(file)
  const common = {
    start: 0,
    end: 0,
    width: 0,
    height: 0,
    fps: input.values.fps,
    format,
    audio: true,
    signal,
    progress,
  } as const
  const values = input.values

  if (values.mode === "compress") {
    const clip = await recordClip(file, {
      ...common,
      quality: values.quality,
      scale: Math.min(100, Math.max(25, values.scale)) / 100,
      suffix: "-compressed",
    })
    return {
      blocks: [
        B.file(clip.file.name, clip.file.type || `video/${format}`, clip.file),
        B.stats([
          ["Source", `${file.name} · ${fmt.bytes(file.size)}`],
          ["Scale", `${Math.round(values.scale)}% · ${clip.width} × ${clip.height} px`],
          ["Quality", values.quality],
          [
            "Range",
            `${timecode(clip.start)} – ${timecode(clip.end)} · ${clip.duration.toFixed(1)} s`,
          ],
          ["Output", `${clip.file.name} · ${fmt.bytes(clip.file.size)}`],
        ]),
      ],
      primaryText: videoSummary(
        "Compressed",
        file,
        clip,
        `Scaled to ${Math.round(values.scale)}% at ${values.quality} quality.`,
      ),
    }
  }

  if (values.mode === "crop") {
    const clip = await recordClip(file, {
      ...common,
      quality: "high",
      crop: {
        x: values.cropX,
        y: values.cropY,
        width: values.cropWidth,
        height: values.cropHeight,
      },
      suffix: "-cropped",
    })
    return {
      blocks: [
        B.file(clip.file.name, clip.file.type || `video/${format}`, clip.file),
        B.stats([
          ["Source", `${file.name} · ${fmt.bytes(file.size)}`],
          [
            "Crop box",
            `${values.cropX}, ${values.cropY} · ${values.cropWidth} × ${values.cropHeight} px`,
          ],
          ["Output size", `${clip.width} × ${clip.height} px`],
          [
            "Range",
            `${timecode(clip.start)} – ${timecode(clip.end)} · ${clip.duration.toFixed(1)} s`,
          ],
          ["Output", `${clip.file.name} · ${fmt.bytes(clip.file.size)}`],
        ]),
      ],
      primaryText: videoSummary(
        "Cropped",
        file,
        clip,
        `Crop box at (${values.cropX}, ${values.cropY}) with ${values.cropWidth} × ${values.cropHeight} px; output is ${clip.width} × ${clip.height} px.`,
      ),
    }
  }

  if (values.mode === "rotate") {
    const rotation = rotationOf(values.rotation)
    const flip = flipOf(values.flip)
    const clip = await recordClip(file, {
      ...common,
      quality: "high",
      rotation,
      flip,
      suffix: "-rotated",
    })
    return {
      blocks: [
        B.file(clip.file.name, clip.file.type || `video/${format}`, clip.file),
        B.stats([
          ["Source", `${file.name} · ${fmt.bytes(file.size)}`],
          ["Rotation", `${rotation}°${flip === "none" ? "" : ` · ${flip} flip`}`],
          ["Output size", `${clip.width} × ${clip.height} px`],
          [
            "Range",
            `${timecode(clip.start)} – ${timecode(clip.end)} · ${clip.duration.toFixed(1)} s`,
          ],
          ["Output", `${clip.file.name} · ${fmt.bytes(clip.file.size)}`],
        ]),
      ],
      primaryText: videoSummary(
        "Rotated",
        file,
        clip,
        `Rotated ${rotation}°${flip === "none" ? "" : ` and flipped ${flip}`}; output is ${clip.width} × ${clip.height} px.`,
      ),
    }
  }

  const speed = Math.min(4, Math.max(0.25, values.speed))
  const clip = await recordClip(file, {
    ...common,
    quality: "high",
    playbackRate: speed,
    suffix: `-${speed}x`,
  })
  return {
    blocks: [
      B.file(clip.file.name, clip.file.type || `video/${format}`, clip.file),
      B.stats([
        ["Source", `${file.name} · ${fmt.bytes(file.size)}`],
        ["Speed", `${speed}×`],
        ["Output length", `${clip.duration.toFixed(1)} s`],
        [
          "Range",
          `${timecode(clip.start)} – ${timecode(clip.end)} · source ${(clip.end - clip.start).toFixed(1)} s`,
        ],
        ["Output", `${clip.file.name} · ${fmt.bytes(clip.file.size)}`],
      ]),
    ],
    primaryText: videoSummary(
      speed > 1 ? "Sped up" : "Slowed down",
      file,
      clip,
      `Playback rate ${speed}×; output is ${clip.duration.toFixed(1)} s long.`,
    ),
  }
}

/**
 * The browser recorder encodes in real time on the main thread, so every mode
 * shares `recordClip` and its audio, track, recorder and URL teardown.
 */
export default defineJob(meta, {
  runsIn: "main",
  run: (input, ctx) =>
    catchMediaInput(ctx.signal, "Could not edit this video", async () =>
      editVideo(input, ctx.progress, ctx.signal),
    ),
})
