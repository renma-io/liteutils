import type { ToolModule } from "../index.ts"
import { notImplemented } from "./_shared.ts"

const imageResize: ToolModule = {
  slug: "image-resize",
  run: () => notImplemented("image-resize", "image"),
}

const imageConvert: ToolModule = {
  slug: "image-convert",
  run: () => notImplemented("image-convert", "image"),
}

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "image-resize": imageResize,
  "image-convert": imageConvert,
}
