import type { RecipeOutput, RecipeStep } from "@liteutils/flow"
import type { AcceptToken } from "@liteutils/toolkit"

/**
 * The naming and path rules every stack entry point shares (CONTRACTS §11.7).
 * A folder pick keeps the browser's relative path, so the stack row, the item
 * name and the future ZIP all talk about the same file inside its folder.
 */
export interface StackFileLike {
  readonly name: string
  readonly webkitRelativePath?: string | undefined
}

export const STACK_FILE_LIMIT = 500

export const DEFAULT_STACK_DELIVERY: RecipeOutput = {
  naming: "{name}.{ext}",
  deliver: "auto",
}

/**
 * Normalize a folder-relative path. The root folder is deliberately kept:
 * `photos/raw/one.png` is what the person picked, and the ZIP should not
 * flatten two `one.png` files from different folders into a collision.
 */
export const normalizeStackPath = (value: string, fallback = "file"): string => {
  const segments = value
    .replaceAll("\\", "/")
    .split("/")
    .filter((segment) => segment.length > 0 && segment !== "." && segment !== "..")
  return segments.length > 0 ? segments.join("/") : fallback
}

/** A folder pick's relative path, or the plain name for a loose file. */
export const stackPathFor = (file: StackFileLike): string => {
  const relative = typeof file.webkitRelativePath === "string" ? file.webkitRelativePath.trim() : ""
  return normalizeStackPath(relative.length > 0 ? relative : file.name, file.name || "file")
}

export const stackNameFor = (toolName: string, count: number): string =>
  `${toolName} · ${count} ${count === 1 ? "file" : "files"}`

export const stackStepFor = (input: {
  readonly tool: string
  readonly impl: string
  readonly values: Readonly<Record<string, unknown>>
  readonly version?: number | undefined
  readonly mode?: "each" | "all" | undefined
}): RecipeStep => ({
  id: crypto.randomUUID(),
  tool: input.tool,
  impl: input.impl,
  v: input.version ?? 1,
  values: { ...input.values },
  ...(input.mode === undefined ? {} : { mode: input.mode }),
})

const TOKEN_NOUNS: Readonly<Partial<Record<AcceptToken, readonly [string, string]>>> = {
  image: ["image", "images"],
  pdf: ["PDF", "PDFs"],
  video: ["video", "videos"],
  audio: ["audio file", "audio files"],
  zip: ["archive", "archives"],
  font: ["font", "fonts"],
  svg: ["SVG", "SVGs"],
  csv: ["CSV file", "CSV files"],
  json: ["JSON file", "JSON files"],
  text: ["text file", "text files"],
  markdown: ["Markdown file", "Markdown files"],
  docx: ["Word document", "Word documents"],
  pptx: ["PowerPoint deck", "PowerPoint decks"],
  any: ["file", "files"],
}

const nounFor = (tokens: ReadonlyArray<AcceptToken>, count: number): string => {
  for (const token of tokens) {
    const pair = TOKEN_NOUNS[token]
    if (pair !== undefined) return count === 1 ? pair[0] : pair[1]
  }
  return count === 1 ? "file" : "files"
}

/**
 * The home drop and Desk palette read like an action, not a tool name:
 * "Compress 12 images". A one-file selection keeps the tool's own name.
 */
export const suggestionLabel = (
  tool: {
    readonly name: string
    readonly primaryAction?: string | undefined
    readonly accepts: ReadonlyArray<AcceptToken>
  },
  count: number,
): string => {
  if (count <= 1) return tool.name
  const action = tool.primaryAction?.trim() ?? ""
  if (action.length > 0) {
    const noun = `${count} ${nounFor(tool.accepts, count)}`
    // "Compress 12 images" reads as an action; a phrase with its own object
    // ("Count words") keeps a separator so the label stays grammatical.
    return action.includes(" ") ? `${action} · ${noun}` : `${action} ${noun}`
  }
  return `${tool.name} · ${count} files`
}
