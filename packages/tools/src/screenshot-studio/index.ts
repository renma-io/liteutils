import { defineWorkspace } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { frameImageFile } from "./frame.ts"

/**
 * The live frame preview is the interactive surface; `batch` renders the same
 * frame from the fields for recipes and stacks. Canvas keeps both on the main
 * thread.
 */
export default defineWorkspace(meta, {
  component: () => import("./Workspace.ts"),
  batch: {
    runsIn: "main",
    run: async (input, ctx) => {
      const file = input.files[0]
      if (file === undefined) throw new Error("Choose a screenshot to frame.")
      return frameImageFile(file, input.values, ctx.progress, ctx.signal)
    },
  },
})
