import { B, defineJob, fmt, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  catchMediaInput,
  isGifFile,
  isVideoFile,
  mediaBytesFile,
  MediaInputError,
  mediaInputError,
  timecode,
  withSuffix,
} from "../_shared/media.ts"
import {
  decodeGifFrames,
  drawVideoFrame,
  guardVideoSize,
  loadVideo,
  seekVideo,
  zipPngEntries,
} from "../_shared/video.ts"
import { abortIfNeeded, context2d, createCanvas, pngBytes } from "../_shared/media.ts"

type GifFramesValues = ValuesOf<typeof meta.fields>

interface FrameEntry {
  readonly name: string
  readonly bytes: Uint8Array
}

const extractGifFrames = async (
  file: File,
  maxFrames: number,
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const result = await decodeGifFrames(file, maxFrames, {
    signal,
    progress: (fraction) => progress(10 + Math.round(fraction * 55), "Reading GIF frames"),
  })
  const truncated = result.total > result.entries.length
  const details = [
    result.fallback
      ? "This browser cannot step through every GIF frame, so only the first frame was extracted. A current Chrome, Edge, or Firefox can extract the full animation."
      : `Extracted ${result.entries.length} of ${result.total} frames.`,
    `Frame size: ${result.width} × ${result.height} px${truncated ? " · capped by the maximum-frames setting" : ""}`,
  ]

  if (result.entries.length === 1) {
    const only = result.entries[0]
    if (only === undefined) return mediaInputError("No frames to extract.")
    const output = mediaBytesFile(only.name, "image/png", only.bytes)
    progress(100, "Done")
    return {
      blocks: [
        B.file(output.name, "image/png", output),
        B.stats([
          ["Source", `${file.name} · ${fmt.bytes(file.size)}`],
          ["Frames", `1 of ${result.total}`],
          ["Frame size", `${result.width} × ${result.height} px`],
        ]),
        ...(result.fallback
          ? [
              B.notice(
                "warn",
                "Only the first GIF frame was extracted",
                "This browser cannot step through every GIF frame. A current Chrome, Edge, or Firefox can extract the full animation.",
              ),
            ]
          : []),
      ],
      primaryText: [`Split ${file.name}`, ...details, `Output: ${only.name}`].join("\n"),
    }
  }

  progress(80, "Building the ZIP")
  const archiveName = withSuffix(file.name, "-frames", "zip")
  const archive = await zipPngEntries(result.entries, archiveName)
  progress(100, "Done")
  return {
    blocks: [
      B.file(archive.name, "application/zip", archive),
      B.stats([
        ["Source", `${file.name} · ${fmt.bytes(file.size)}`],
        ["Frames", `${result.entries.length} of ${result.total}`],
        [
          "Frame size",
          `${result.width} × ${result.height} px${truncated ? " · capped" : ""}`,
        ],
        ["Output", `${archive.name} · ${fmt.bytes(archive.size)}`],
      ]),
    ],
    primaryText: [
      `Split ${file.name}`,
      ...details,
      `Output: ${archive.name} (${fmt.bytes(archive.size)})`,
    ].join("\n"),
  }
}

const extractVideoFrames = async (
  file: File,
  values: GifFramesValues,
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  progress(3, "Reading video")
  const loaded = await loadVideo(file, signal)
  try {
    const fps = Math.min(15, Math.max(1, Math.round(values.fps)))
    guardVideoSize(loaded.width, loaded.height)
    const available = Math.max(1, Math.floor(loaded.duration * fps))
    const count = Math.min(values.maxFrames, available)
    const canvas = createCanvas(loaded.width, loaded.height)
    const context = context2d(canvas)
    const entries: Array<FrameEntry> = []
    for (let index = 0; index < count; index += 1) {
      abortIfNeeded(signal)
      progress(8 + Math.round((index / count) * 75), `Reading frame ${index + 1} of ${count}`)
      await seekVideo(loaded.video, Math.min(loaded.duration - 0.001, index / fps), signal)
      drawVideoFrame(context, loaded.video, loaded.width, loaded.height)
      entries.push({
        name: `frame-${String(index + 1).padStart(3, "0")}.png`,
        bytes: await pngBytes(canvas),
      })
    }
    const truncated = available > count
    progress(86, "Building the ZIP")
    const archiveName = withSuffix(file.name, "-frames", "zip")
    const archive = await zipPngEntries(entries, archiveName)
    progress(100, "Done")
    return {
      blocks: [
        B.file(archive.name, "application/zip", archive),
        B.stats([
          ["Source", `${file.name} · ${fmt.bytes(file.size)}`],
          ["Frames", `${entries.length}${truncated ? " · capped" : ""}`],
          ["Frame size", `${loaded.width} × ${loaded.height} px`],
          ["Output", `${archive.name} · ${fmt.bytes(archive.size)}`],
        ]),
      ],
      primaryText: [
        `Split ${file.name} at ${fps} fps`,
        `Extracted ${entries.length} frames${truncated ? " (capped by the maximum-frames setting)" : ""}.`,
        `Frame size: ${loaded.width} × ${loaded.height} px · clip ${timecode(loaded.duration)}`,
        `Output: ${archive.name} (${fmt.bytes(archive.size)})`,
      ].join("\n"),
    }
  } finally {
    loaded.close()
  }
}

const extractFrames = async (
  input: {
    readonly files: ReadonlyArray<File>
    readonly values: GifFramesValues
  },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = input.files[0]
  if (file === undefined) throw new MediaInputError("Choose an animated GIF or a short video.")
  const maxFrames = Math.min(600, Math.max(1, Math.round(input.values.maxFrames)))
  if (isGifFile(file)) return extractGifFrames(file, maxFrames, progress, signal)
  if (!isVideoFile(file)) {
    mediaInputError(
      `${file.name} is neither a GIF nor a video. Choose an animated GIF or a short MP4, WebM, or MOV clip.`,
    )
  }
  return extractVideoFrames(file, input.values, progress, signal)
}

/**
 * ImageDecoder, `<video>` seeking and canvas PNG writes need the page, so the
 * job stays on the main thread and checks the signal between frames.
 */
export default defineJob(meta, {
  runsIn: "main",
  run: (input, ctx) =>
    catchMediaInput(ctx.signal, "Could not extract these frames", async () =>
      extractFrames(input, ctx.progress, ctx.signal),
    ),
})
