import { B, defineJob, fmt, type Result } from "@liteutils/toolkit"
import { catchMediaInput, requireVideo, timecode } from "../_shared/media.ts"
import { loadVideo } from "../_shared/video.ts"
import { describeVideo } from "./inspect.ts"
import { meta } from "./meta.ts"

const inspectVideo = async (
  input: {
    readonly files: ReadonlyArray<File>
    readonly values: { readonly includeTimes: boolean }
  },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = requireVideo(input.files, "Choose a video to inspect.")
  progress(10, "Reading video")
  const loaded = await loadVideo(file, signal)
  try {
    const report = describeVideo(
      {
        name: file.name,
        size: file.size,
        mime: file.type,
        duration: loaded.duration,
        width: loaded.width,
        height: loaded.height,
      },
      input.values.includeTimes,
    )
    progress(85, "Building the report")
    const items: Array<readonly [string, string]> = [
      ["File", file.name],
      ["Type", file.type || "video"],
      ["Size", fmt.bytes(file.size)],
      ["Frame", `${loaded.width} × ${loaded.height} px`],
      ["Duration", `${loaded.duration.toFixed(1)} s`],
    ]
    if (report.timings.length > 0) items.push(["Timings", report.timings.join(" · ")])
    return {
      primaryText: report.text,
      blocks: [
        B.metric("Duration", timecode(loaded.duration), {
          caption: `${loaded.width} × ${loaded.height} px · ${fmt.bytes(file.size)}`,
        }),
        B.stats(items),
        B.code("text", report.text, { fileName: "video-metadata.txt" }),
      ],
    }
  } finally {
    loaded.close()
  }
}

/** Metadata comes from the browser's video element, which lives on the main thread. */
export default defineJob(meta, {
  runsIn: "main",
  run: (input, ctx) =>
    catchMediaInput(ctx.signal, "Could not inspect this video", async () =>
      inspectVideo(input, ctx.progress, ctx.signal),
    ),
})
