import type { ToolModule } from "../index.ts"
import { notImplemented } from "./_shared.ts"

const tool0: ToolModule = {
  slug: "image-resize",
  run: () => notImplemented("image-resize", "native"),
}

const tool1: ToolModule = {
  slug: "image-convert",
  run: () => notImplemented("image-convert", "native"),
}

const tool2: ToolModule = {
  slug: "image-compress",
  run: () => notImplemented("image-compress", "native"),
}

const tool3: ToolModule = {
  slug: "image-crop",
  run: () => notImplemented("image-crop", "native"),
}

const tool4: ToolModule = {
  slug: "image-rotate",
  run: () => notImplemented("image-rotate", "native"),
}

const tool5: ToolModule = {
  slug: "image-watermark",
  run: () => notImplemented("image-watermark", "native"),
}

const tool6: ToolModule = {
  slug: "image-to-base64",
  run: () => notImplemented("image-to-base64", "native"),
}

const tool7: ToolModule = {
  slug: "image-palette",
  run: () => notImplemented("image-palette", "native"),
}

const tool8: ToolModule = {
  slug: "favicon-generator",
  run: () => notImplemented("favicon-generator", "native"),
}

const tool9: ToolModule = {
  slug: "remove-background",
  run: () => notImplemented("remove-background", "native"),
}

const tool10: ToolModule = {
  slug: "screenshot-studio",
  run: () => notImplemented("screenshot-studio", "native"),
}

const tool11: ToolModule = {
  slug: "image-compare",
  run: () => notImplemented("image-compare", "native"),
}

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "image-resize": tool0,
  "image-convert": tool1,
  "image-compress": tool2,
  "image-crop": tool3,
  "image-rotate": tool4,
  "image-watermark": tool5,
  "image-to-base64": tool6,
  "image-palette": tool7,
  "favicon-generator": tool8,
  "remove-background": tool9,
  "screenshot-studio": tool10,
  "image-compare": tool11,
}
