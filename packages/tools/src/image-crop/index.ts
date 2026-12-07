import { defineWorkspace } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { cropImageFile } from "./crop.ts"

/**
 * The crop preview owns the interactive surface; `batch` is the same fixed
 * box for recipes and stacks. Canvas decoding keeps both on the main thread,
 * like the other image jobs.
 */
export default defineWorkspace(meta, {
  component: () => import("./Workspace.ts"),
  batch: {
    runsIn: "main",
    run: async (input, ctx) => {
      const file = input.files[0]
      if (file === undefined) throw new Error("Choose an image to crop.")
      return cropImageFile(file, input.values, ctx.progress, ctx.signal)
    },
  },
})
