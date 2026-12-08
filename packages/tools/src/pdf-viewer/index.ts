import { B, defineWorkspace, type Result } from "@liteutils/toolkit"
import { PdfInputError } from "../_shared/pdf.ts"
import { meta } from "./meta.ts"
import { exportPage } from "./viewer.ts"

/**
 * The interactive viewer owns the current page and zoom; the batch is the
 * same page-to-PNG operation with the page from the fields. Rendering needs a
 * canvas and pdf.js, so both run on the main thread.
 */
export default defineWorkspace(meta, {
  component: () => import("./Workspace.ts"),
  batch: {
    runsIn: "main",
    run: async (input, ctx): Promise<Result> => {
      const file = input.files[0]
      if (file === undefined) {
        return {
          blocks: [B.notice("error", "Choose a PDF to view.", "Stage a PDF file and try again.")],
        }
      }
      try {
        return await exportPage(
          file,
          input.values.page,
          input.values.dpi,
          input.values.outputName,
          ctx.progress,
          ctx.signal,
        )
      } catch (cause) {
        if (ctx.signal.aborted) throw new DOMException("The job was cancelled.", "AbortError")
        if (cause instanceof PdfInputError) {
          return { blocks: [B.notice("error", "Could not render this PDF", cause.message)] }
        }
        throw cause
      }
    },
  },
})
