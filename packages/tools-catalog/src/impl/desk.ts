import type { ToolModule } from "../index.ts"
import { notImplemented } from "./_shared.ts"

const tool0: ToolModule = {
  slug: "zip-create",
  run: () => notImplemented("zip-create", "native"),
}

const tool1: ToolModule = {
  slug: "zip-tool",
  run: () => notImplemented("zip-tool", "native"),
}

const tool2: ToolModule = {
  slug: "batch-rename",
  run: () => notImplemented("batch-rename", "native"),
}

const tool3: ToolModule = {
  slug: "duplicate-files",
  run: () => notImplemented("duplicate-files", "native"),
}

const tool4: ToolModule = {
  slug: "file-compare",
  run: () => notImplemented("file-compare", "native"),
}

const tool5: ToolModule = {
  slug: "file-inspector",
  run: () => notImplemented("file-inspector", "native"),
}

const tool6: ToolModule = {
  slug: "file-type-detector",
  run: () => notImplemented("file-type-detector", "native"),
}

const tool7: ToolModule = {
  slug: "zip-browser",
  run: () => notImplemented("zip-browser", "native"),
}

const tool8: ToolModule = {
  slug: "folder-inspector",
  run: () => notImplemented("folder-inspector", "native"),
}

const tool9: ToolModule = {
  slug: "file-hash",
  run: () => notImplemented("file-hash", "native"),
}

const tool10: ToolModule = {
  slug: "hex-viewer",
  run: () => notImplemented("hex-viewer", "native"),
}

const tool11: ToolModule = {
  slug: "batch-images",
  run: () => notImplemented("batch-images", "native"),
}

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "zip-create": tool0,
  "zip-tool": tool1,
  "batch-rename": tool2,
  "duplicate-files": tool3,
  "file-compare": tool4,
  "file-inspector": tool5,
  "file-type-detector": tool6,
  "zip-browser": tool7,
  "folder-inspector": tool8,
  "file-hash": tool9,
  "hex-viewer": tool10,
  "batch-images": tool11,
}
