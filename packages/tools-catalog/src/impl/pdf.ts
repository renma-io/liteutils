import type { ToolModule } from "../index.ts"
import { notImplemented } from "./_shared.ts"

const tool0: ToolModule = {
  slug: "pdf-merge",
  run: () => notImplemented("pdf-merge", "native"),
}

const tool1: ToolModule = {
  slug: "pdf-split",
  run: () => notImplemented("pdf-split", "native"),
}

const tool2: ToolModule = {
  slug: "pdf-compress",
  run: () => notImplemented("pdf-compress", "native"),
}

const tool3: ToolModule = {
  slug: "pdf-organizer",
  run: () => notImplemented("pdf-organizer", "native"),
}

const tool4: ToolModule = {
  slug: "pdf-sign",
  run: () => notImplemented("pdf-sign", "native"),
}

const tool5: ToolModule = {
  slug: "pdf-redact",
  run: () => notImplemented("pdf-redact", "native"),
}

const tool6: ToolModule = {
  slug: "pdf-watermark",
  run: () => notImplemented("pdf-watermark", "native"),
}

const tool7: ToolModule = {
  slug: "pdf-page-numbers",
  run: () => notImplemented("pdf-page-numbers", "native"),
}

const tool8: ToolModule = {
  slug: "images-to-pdf",
  run: () => notImplemented("images-to-pdf", "native"),
}

const tool9: ToolModule = {
  slug: "pdf-to-images",
  run: () => notImplemented("pdf-to-images", "native"),
}

const tool10: ToolModule = {
  slug: "pdf-flatten",
  run: () => notImplemented("pdf-flatten", "native"),
}

const tool11: ToolModule = {
  slug: "pdf-compare",
  run: () => notImplemented("pdf-compare", "native"),
}

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "pdf-merge": tool0,
  "pdf-split": tool1,
  "pdf-compress": tool2,
  "pdf-organizer": tool3,
  "pdf-sign": tool4,
  "pdf-redact": tool5,
  "pdf-watermark": tool6,
  "pdf-page-numbers": tool7,
  "images-to-pdf": tool8,
  "pdf-to-images": tool9,
  "pdf-flatten": tool10,
  "pdf-compare": tool11,
}
