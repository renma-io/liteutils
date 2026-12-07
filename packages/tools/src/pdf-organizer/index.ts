import { defineWorkspace } from "@liteutils/toolkit"
import { loadPdf, requirePdfFile } from "../_shared/pdf.ts"
import { meta } from "./meta.ts"
import { organizeLoadedPdf, parsePageOrder } from "./organize.ts"

/**
 * The editor is the main surface; `batch` is the same page copy for recipes
 * and stacks, where there is no grid to drag. It stays worker-safe: pdf-lib
 * only, no DOM.
 */
export default defineWorkspace(meta, {
  component: () => import("./Workspace.ts"),
  batch: {
    runsIn: "worker",
    run: async (input, ctx) => {
      const file = input.files[0]
      if (file === undefined) throw new Error("Stage a PDF to organize.")
      const source = await loadPdf(requirePdfFile(file))
      const order = parsePageOrder(input.values.order, source.getPageCount())
      return organizeLoadedPdf(source, order, input.values.outputName, ctx.progress, ctx.signal)
    },
  },
})
