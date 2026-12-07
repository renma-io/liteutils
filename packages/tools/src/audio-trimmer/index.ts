import { defineWorkspace } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { trimAudioFile } from "./trim.ts"

/**
 * The waveform editor is the interactive surface; `batch` cuts by the same
 * start/end fields for recipes and stacks. Web Audio decoding keeps both on
 * the main thread.
 */
export default defineWorkspace(meta, {
  component: () => import("./Workspace.ts"),
  batch: {
    runsIn: "main",
    run: async (input, ctx) => {
      const file = input.files[0]
      if (file === undefined) throw new Error("Choose an audio file to trim.")
      return trimAudioFile(file, input.values, ctx.progress, ctx.signal)
    },
  },
})
