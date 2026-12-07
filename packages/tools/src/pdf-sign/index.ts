import { defineWorkspace } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { signPdfFile } from "./sign.ts"

/**
 * The page preview is the editor; `batch` signs the same page and corner with
 * the same option fields. Standard-font stamping is pure pdf-lib, so the
 * pooled worker runs recipes and stacks.
 */
export default defineWorkspace(meta, {
  component: () => import("./Workspace.ts"),
  batch: {
    runsIn: "worker",
    run: async (input, ctx) => {
      const file = input.files[0]
      if (file === undefined) throw new Error("Stage a PDF to sign.")
      return signPdfFile(file, input.values, ctx.progress, ctx.signal)
    },
  },
})
