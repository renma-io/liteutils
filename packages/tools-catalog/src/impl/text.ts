import type { ToolModule } from "../index.ts"
import { notImplemented } from "./_shared.ts"

const tool0: ToolModule = {
  slug: "word-count",
  run: () => notImplemented("word-count", "native"),
}

const tool1: ToolModule = {
  slug: "case-converter",
  run: () => notImplemented("case-converter", "native"),
}

const tool2: ToolModule = {
  slug: "find-replace",
  run: () => notImplemented("find-replace", "native"),
}

const tool3: ToolModule = {
  slug: "remove-duplicate-lines",
  run: () => notImplemented("remove-duplicate-lines", "native"),
}

const tool4: ToolModule = {
  slug: "sort-lines",
  run: () => notImplemented("sort-lines", "native"),
}

const tool5: ToolModule = {
  slug: "markdown-preview",
  run: () => notImplemented("markdown-preview", "native"),
}

const tool6: ToolModule = {
  slug: "markdown-to-html",
  run: () => notImplemented("markdown-to-html", "native"),
}

const tool7: ToolModule = {
  slug: "slug-generator",
  run: () => notImplemented("slug-generator", "native"),
}

const tool8: ToolModule = {
  slug: "reading-time",
  run: () => notImplemented("reading-time", "native"),
}

const tool9: ToolModule = {
  slug: "flashcards",
  run: () => notImplemented("flashcards", "native"),
}

const tool10: ToolModule = {
  slug: "lorem-ipsum",
  run: () => notImplemented("lorem-ipsum", "native"),
}

const tool11: ToolModule = {
  slug: "text-cleaner",
  run: () => notImplemented("text-cleaner", "native"),
}

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "word-count": tool0,
  "case-converter": tool1,
  "find-replace": tool2,
  "remove-duplicate-lines": tool3,
  "sort-lines": tool4,
  "markdown-preview": tool5,
  "markdown-to-html": tool6,
  "slug-generator": tool7,
  "reading-time": tool8,
  "flashcards": tool9,
  "lorem-ipsum": tool10,
  "text-cleaner": tool11,
}
