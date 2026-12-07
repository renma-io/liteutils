import { defineWorkspace } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { trimVideoFile } from "./trim.ts"

/**
 * The timeline editor is the main surface; `batch` lets a recipe or stack cut
 * by the same start/end/quality/fps fields. The browser's recorder runs in
 * real time on the main thread, exactly like the video jobs.
 */
export default defineWorkspace(meta, {
  component: () => import("./Workspace.ts"),
  batch: {
    runsIn: "main",
    run: async (input, ctx) => {
      const file = input.files[0]
      if (file === undefined) throw new Error("Choose a video to trim.")
      return trimVideoFile(file, input.values, ctx.progress, ctx.signal)
    },
  },
})
