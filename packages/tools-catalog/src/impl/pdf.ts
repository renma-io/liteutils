import type { ToolModule } from "../index.ts"
import { notImplemented } from "./_shared.ts"

const pdfMerge: ToolModule = {
  slug: "pdf-merge",
  run: () => notImplemented("pdf-merge", "pdf"),
}

const pdfSplit: ToolModule = {
  slug: "pdf-split",
  run: () => notImplemented("pdf-split", "pdf"),
}

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "pdf-merge": pdfMerge,
  "pdf-split": pdfSplit,
}
