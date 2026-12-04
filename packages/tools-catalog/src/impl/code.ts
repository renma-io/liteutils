import type { ToolModule } from "../index.ts"
import { notImplemented } from "./_shared.ts"

const tool0: ToolModule = {
  slug: "json-format",
  run: () => notImplemented("json-format", "native"),
}

const tool1: ToolModule = {
  slug: "json-to-csv",
  run: () => notImplemented("json-to-csv", "native"),
}

const tool2: ToolModule = {
  slug: "csv-to-json",
  run: () => notImplemented("csv-to-json", "native"),
}

const tool3: ToolModule = {
  slug: "csv-cleaner",
  run: () => notImplemented("csv-cleaner", "native"),
}

const tool4: ToolModule = {
  slug: "regex-tester",
  run: () => notImplemented("regex-tester", "native"),
}

const tool5: ToolModule = {
  slug: "text-diff",
  run: () => notImplemented("text-diff", "native"),
}

const tool6: ToolModule = {
  slug: "hash-generate",
  run: () => notImplemented("hash-generate", "native"),
}

const tool7: ToolModule = {
  slug: "jwt-decoder",
  run: () => notImplemented("jwt-decoder", "native"),
}

const tool8: ToolModule = {
  slug: "base64",
  run: () => notImplemented("base64", "native"),
}

const tool9: ToolModule = {
  slug: "url-encoder",
  run: () => notImplemented("url-encoder", "native"),
}

const tool10: ToolModule = {
  slug: "url-decoder",
  run: () => notImplemented("url-decoder", "native"),
}

const tool11: ToolModule = {
  slug: "sql-formatter",
  run: () => notImplemented("sql-formatter", "native"),
}

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "json-format": tool0,
  "json-to-csv": tool1,
  "csv-to-json": tool2,
  "csv-cleaner": tool3,
  "regex-tester": tool4,
  "text-diff": tool5,
  "hash-generate": tool6,
  "jwt-decoder": tool7,
  "base64": tool8,
  "url-encoder": tool9,
  "url-decoder": tool10,
  "sql-formatter": tool11,
}
