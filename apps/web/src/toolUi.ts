import { inputModeUsesFiles, type ToolManifest } from "@liteutils/domain"

/**
 * Per-tool presentation hints. The catalog describes what a tool needs and
 * does; this table describes how the result should be shown and whether the
 * tool can recompute while the user types. Keeping it in the web app means the
 * domain manifest stays a contract, not a view model.
 *
 * The families follow docs/TOOL_UX_RESEARCH.md: one deep layout per kind of
 * tool instead of one generic form for all 144.
 */
export const TOOL_FAMILIES = [
  "document",
  "media",
  "text",
  "calculator",
  "studio",
  "inspector",
  "generator",
  "builder",
  "converter",
] as const
export type ToolFamily = (typeof TOOL_FAMILIES)[number]

/**
 * How the textual part of a result is rendered. File artifacts are rendered
 * from their MIME type automatically (image, audio, video, PDF, download).
 */
export const TOOL_OUTPUTS = [
  "metric",
  "stats",
  "table",
  "code",
  "diff",
  "json",
  "color",
] as const
export type ToolOutput = (typeof TOOL_OUTPUTS)[number]

export interface ToolUiHint {
  readonly family: ToolFamily
  readonly outputs: ReadonlyArray<ToolOutput>
  readonly live: boolean
}

const hint = (
  family: ToolFamily,
  outputs: ReadonlyArray<ToolOutput>,
): { family: ToolFamily; outputs: ReadonlyArray<ToolOutput> } => ({ family, outputs })

const HINTS: Readonly<
  Record<
    string,
    { readonly family: ToolFamily; readonly outputs: ReadonlyArray<ToolOutput> }
  >
> = {
  // Paperwork
  "pdf-merge": hint("document", ["stats"]),
  "pdf-split": hint("document", ["stats"]),
  "pdf-compress": hint("document", ["stats"]),
  "pdf-organizer": hint("document", ["stats"]),
  "pdf-sign": hint("document", ["stats"]),
  "pdf-redact": hint("document", ["stats"]),
  "pdf-watermark": hint("document", ["stats"]),
  "pdf-page-numbers": hint("document", ["stats"]),
  "images-to-pdf": hint("document", ["stats"]),
  "pdf-to-images": hint("document", ["stats"]),
  "pdf-flatten": hint("document", ["stats"]),
  "pdf-compare": hint("document", ["stats"]),

  // Snapshots
  "image-resize": hint("media", ["stats"]),
  "image-convert": hint("media", ["stats"]),
  "image-compress": hint("media", ["stats"]),
  "image-crop": hint("media", ["stats"]),
  "image-rotate": hint("media", ["stats"]),
  "image-watermark": hint("media", ["stats"]),
  "image-to-base64": hint("text", ["code", "stats"]),
  "image-palette": hint("studio", ["color", "code"]),
  "favicon-generator": hint("media", ["stats"]),
  "remove-background": hint("media", ["stats"]),
  "screenshot-studio": hint("media", ["stats"]),
  "image-compare": hint("media", ["stats"]),

  // Sound & Motion
  "video-trim": hint("media", ["stats"]),
  "video-converter": hint("media", ["stats"]),
  "extract-audio": hint("media", ["stats"]),
  "audio-trimmer": hint("media", ["stats"]),
  "audio-converter": hint("media", ["stats"]),
  "normalize-audio": hint("media", ["stats"]),
  "video-to-gif": hint("media", ["stats"]),
  "gif-frames": hint("media", ["stats"]),
  "voice-recorder": hint("media", ["stats"]),
  "audio-waveform": hint("media", ["stats"]),
  "mute-video": hint("media", ["stats"]),
  "video-resize": hint("media", ["stats"]),

  // Code & Data
  "json-format": hint("text", ["code", "stats"]),
  "json-to-csv": hint("text", ["table", "code"]),
  "csv-to-json": hint("text", ["table", "code"]),
  "csv-cleaner": hint("text", ["table", "stats"]),
  "regex-tester": hint("text", ["stats", "table"]),
  "text-diff": hint("text", ["diff"]),
  "hash-generate": hint("text", ["code", "stats"]),
  "jwt-decoder": hint("inspector", ["json", "stats"]),
  base64: hint("text", ["code", "stats"]),
  "url-encoder": hint("text", ["code"]),
  "url-decoder": hint("text", ["code", "table"]),
  "sql-formatter": hint("text", ["code"]),

  // Words
  "word-count": hint("calculator", ["stats"]),
  "case-converter": hint("text", ["code"]),
  "find-replace": hint("text", ["code", "stats"]),
  "remove-duplicate-lines": hint("text", ["code", "stats"]),
  "sort-lines": hint("text", ["code", "stats"]),
  "markdown-preview": hint("text", ["code"]),
  "markdown-to-html": hint("text", ["code"]),
  "slug-generator": hint("text", ["code"]),
  "reading-time": hint("calculator", ["stats"]),
  flashcards: hint("generator", ["table", "code"]),
  "lorem-ipsum": hint("generator", ["code"]),
  "text-cleaner": hint("text", ["code", "stats"]),

  // Studio
  "color-tools": hint("studio", ["color", "stats"]),
  "contrast-checker": hint("studio", ["color", "stats"]),
  "palette-generator": hint("studio", ["color"]),
  "gradient-generator": hint("studio", ["color", "code"]),
  "css-shadow": hint("studio", ["code", "stats"]),
  "border-radius": hint("studio", ["code", "stats"]),
  "type-scale": hint("studio", ["table", "code"]),
  "px-to-rem": hint("converter", ["stats"]),
  "svg-optimizer": hint("text", ["code", "stats"]),
  "svg-to-png": hint("media", ["stats"]),
  "css-pattern-generator": hint("studio", ["code"]),
  "color-blindness-simulator": hint("studio", ["color"]),

  // Ledger
  "loan-calculator": hint("calculator", ["metric", "stats", "table"]),
  "compound-interest": hint("calculator", ["metric", "stats", "table"]),
  "savings-goal": hint("calculator", ["metric", "stats"]),
  "tip-split": hint("calculator", ["metric", "stats"]),
  "salary-converter": hint("converter", ["stats"]),
  "vat-calculator": hint("calculator", ["metric", "stats"]),
  "invoice-generator": hint("builder", ["code", "stats"]),
  "quote-generator": hint("builder", ["code", "stats"]),
  "receipt-generator": hint("builder", ["code", "stats"]),
  "profit-margin": hint("calculator", ["metric", "stats"]),
  "roi-calculator": hint("calculator", ["metric", "stats"]),
  "unit-price": hint("calculator", ["stats", "table"]),

  // Desk
  "zip-create": hint("document", ["stats"]),
  "zip-tool": hint("document", ["stats", "table"]),
  "batch-rename": hint("document", ["table", "stats"]),
  "duplicate-files": hint("inspector", ["stats", "table"]),
  "file-compare": hint("inspector", ["stats"]),
  "file-inspector": hint("inspector", ["stats", "code"]),
  "file-type-detector": hint("inspector", ["metric", "stats"]),
  "zip-browser": hint("inspector", ["table", "stats"]),
  "folder-inspector": hint("inspector", ["table", "stats"]),
  "file-hash": hint("inspector", ["code", "stats"]),
  "hex-viewer": hint("inspector", ["code"]),
  "batch-images": hint("media", ["stats"]),

  // Signal
  "password-generator": hint("generator", ["metric", "stats"]),
  "passphrase-generator": hint("generator", ["metric", "stats"]),
  "uuid-generator": hint("generator", ["code"]),
  "encrypt-text": hint("text", ["code"]),
  "decrypt-text": hint("text", ["code"]),
  "encrypt-file": hint("document", ["stats"]),
  "decrypt-file": hint("document", ["stats"]),
  "exif-viewer": hint("inspector", ["stats", "table"]),
  "exif-remover": hint("media", ["stats"]),
  "jwt-inspect": hint("inspector", ["json", "stats"]),
  "totp-generator": hint("generator", ["metric", "stats"]),
  "text-redactor": hint("text", ["code", "stats"]),

  // Everyday
  "unit-converter": hint("converter", ["metric", "table"]),
  "timezone-converter": hint("converter", ["table"]),
  "number-base-converter": hint("converter", ["table"]),
  "roman-numeral-converter": hint("converter", ["metric", "stats"]),
  "fuel-economy-converter": hint("converter", ["stats"]),
  "typography-converter": hint("converter", ["table"]),
  "date-difference": hint("calculator", ["metric", "stats"]),
  "age-calculator": hint("calculator", ["metric", "stats"]),
  "percentage-calculator": hint("calculator", ["metric", "stats"]),
  "random-picker": hint("generator", ["metric", "code"]),
  "qr-generator": hint("generator", ["stats"]),
  "qr-scanner": hint("inspector", ["code"]),

  // Kitchen
  "recipe-scaler": hint("calculator", ["table", "stats"]),
  "baking-pan-converter": hint("calculator", ["stats", "table"]),
  "ingredient-converter": hint("converter", ["metric", "table"]),
  "coffee-ratio": hint("calculator", ["metric", "stats"]),
  "sourdough-hydration": hint("calculator", ["metric", "table"]),
  "pizza-dough": hint("calculator", ["table"]),
  "brine-calculator": hint("calculator", ["metric", "stats"]),
  "oven-temperature-converter": hint("converter", ["table"]),
  "cooking-time": hint("calculator", ["metric", "stats"]),
  "serving-planner": hint("calculator", ["table"]),
  "grocery-scaler": hint("calculator", ["table"]),
  "butter-converter": hint("converter", ["table"]),

  // Body
  "bmi-calculator": hint("calculator", ["metric", "stats"]),
  "tdee-calculator": hint("calculator", ["metric", "stats"]),
  "macro-calculator": hint("calculator", ["metric", "stats"]),
  "body-fat-calculator": hint("calculator", ["metric", "stats"]),
  "pace-calculator": hint("calculator", ["metric", "stats", "table"]),
  "one-rep-max": hint("calculator", ["metric", "table"]),
  "sleep-calculator": hint("calculator", ["table"]),
  "heart-rate-zones": hint("calculator", ["table"]),
  "pregnancy-due-date": hint("calculator", ["metric", "stats"]),
  "water-intake": hint("calculator", ["metric", "stats"]),
  "step-stride": hint("calculator", ["metric", "stats"]),
  "waist-to-height": hint("calculator", ["metric", "stats"]),
}

const FALLBACK_OUTPUTS: Readonly<Record<ToolFamily, ReadonlyArray<ToolOutput>>> = {
  document: ["stats"],
  media: ["stats"],
  text: ["code"],
  calculator: ["metric", "stats"],
  studio: ["code"],
  inspector: ["stats"],
  generator: ["code"],
  builder: ["code"],
  converter: ["stats"],
}

const FAMILY_BY_ARCHETYPE: Readonly<Record<string, ToolFamily>> = {
  "file-pipeline": "document",
  "text-transform": "text",
  "calculator-generator": "calculator",
  studio: "studio",
}

const familyOf = (tool: ToolManifest): ToolFamily =>
  HINTS[tool.slug]?.family ?? FAMILY_BY_ARCHETYPE[tool.archetype] ?? "text"

/**
 * Tools that recompute while the user types. File tools never do (reading a
 * file is real work), and neither do tools whose result depends on a
 * passphrase the user is still typing.
 */
const NOT_LIVE = new Set(["svg-to-png", "encrypt-text", "decrypt-text"])

const isLive = (tool: ToolManifest, family: ToolFamily): boolean =>
  !inputModeUsesFiles(tool.inputMode) &&
  !NOT_LIVE.has(tool.slug) &&
  !tool.fields.some((field) => field.id.toLowerCase().includes("passphrase")) &&
  (family === "calculator" ||
    family === "converter" ||
    family === "generator" ||
    family === "studio" ||
    family === "text")

export const uiHintFor = (tool: ToolManifest): ToolUiHint => {
  const family = familyOf(tool)
  return {
    family,
    outputs: HINTS[tool.slug]?.outputs ?? FALLBACK_OUTPUTS[family],
    live: isLive(tool, family),
  }
}
