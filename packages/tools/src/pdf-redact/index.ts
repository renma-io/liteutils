import { defineWorkspace } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { redactPdfFile } from "./redact.ts"

/**
 * The page preview is the editor; `batch` repeats the search, burns the boxes
 * into every matched page and flattens those pages. pdf.js rendering keeps the
 * batch on the main thread.
 */
export default defineWorkspace(meta, {
  component: () => import("./Workspace.ts"),
  batch: {
    runsIn: "main",
    run: async (input, ctx) => {
      const file = input.files[0]
      if (file === undefined) throw new Error("Stage a PDF to redact.")
      return redactPdfFile(file, input.values, ctx.progress, ctx.signal)
    },
  },
})
