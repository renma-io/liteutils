import type { ToolManifest } from "@liteutils/domain"
import { getCategory } from "@liteutils/tools-catalog"
import type { IconName } from "./Icon.ts"

/**
 * Per-tool icon overrides. Tools that are not listed fall back to their
 * drawer's icon, so adding a tool to the catalog never breaks the home page.
 * Keep this grouped by drawer to make the set easy to audit.
 */
const TOOL_ICONS: Readonly<Record<string, IconName>> = {
  // Paperwork
  "pdf-merge": "merge",
  "pdf-split": "split",
  "pdf-compress": "compress",
  "pdf-organizer": "list",
  "pdf-sign": "pen",
  "pdf-redact": "eye-off",
  "pdf-watermark": "stamp",
  "pdf-page-numbers": "hash",
  "images-to-pdf": "image",
  "pdf-to-images": "image",
  "pdf-flatten": "layers",
  "pdf-compare": "diff",

  // Snapshots
  "image-resize": "resize",
  "image-convert": "shuffle",
  "image-compress": "compress",
  "image-crop": "crop",
  "image-rotate": "rotate",
  "image-watermark": "stamp",
  "image-to-base64": "code",
  "image-palette": "palette",
  "favicon-generator": "sparkles",
  "remove-background": "scissors",
  "screenshot-studio": "camera",
  "image-compare": "diff",

  // Sound & Motion
  "video-trim": "scissors",
  "video-converter": "shuffle",
  "extract-audio": "music",
  "audio-trimmer": "scissors",
  "audio-converter": "shuffle",
  "normalize-audio": "waveform",
  "video-to-gif": "film",
  "gif-frames": "film",
  "voice-recorder": "mic",
  "audio-waveform": "waveform",
  "mute-video": "film",
  "video-resize": "resize",

  // Code & Data
  "json-format": "code",
  "json-to-csv": "table",
  "csv-to-json": "table",
  "csv-cleaner": "table",
  "regex-tester": "code",
  "text-diff": "diff",
  "hash-generate": "hash",
  "jwt-decoder": "key",
  base64: "code",
  "url-encoder": "link",
  "url-decoder": "link",
  "sql-formatter": "code",

  // Words
  "word-count": "type",
  "case-converter": "type",
  "find-replace": "replace",
  "remove-duplicate-lines": "list",
  "sort-lines": "list",
  "markdown-preview": "eye",
  "markdown-to-html": "code",
  "slug-generator": "link",
  "reading-time": "clock",
  flashcards: "copy",
  "lorem-ipsum": "text",
  "text-cleaner": "sparkles",

  // Studio
  "color-tools": "palette",
  "contrast-checker": "contrast",
  "palette-generator": "palette",
  "gradient-generator": "palette",
  "css-shadow": "square",
  "border-radius": "square",
  "type-scale": "type",
  "px-to-rem": "ruler",
  "svg-optimizer": "code",
  "svg-to-png": "image",
  "css-pattern-generator": "square",
  "color-blindness-simulator": "eye",

  // Ledger
  "loan-calculator": "banknote",
  "compound-interest": "calculator",
  "savings-goal": "banknote",
  "tip-split": "receipt",
  "salary-converter": "banknote",
  "vat-calculator": "calculator",
  "invoice-generator": "receipt",
  "quote-generator": "receipt",
  "receipt-generator": "receipt",
  "profit-margin": "calculator",
  "roi-calculator": "calculator",
  "unit-price": "scale",

  // Desk
  "zip-create": "archive",
  "zip-tool": "archive",
  "batch-rename": "rename",
  "duplicate-files": "copy",
  "file-compare": "diff",
  "file-inspector": "eye",
  "file-type-detector": "file",
  "zip-browser": "archive",
  "folder-inspector": "folder",
  "file-hash": "hash",
  "hex-viewer": "code",
  "batch-images": "image",

  // Signal
  "password-generator": "key",
  "passphrase-generator": "key",
  "uuid-generator": "stamp",
  "encrypt-text": "shield",
  "decrypt-text": "shield",
  "encrypt-file": "shield",
  "decrypt-file": "shield",
  "exif-viewer": "eye",
  "exif-remover": "eye-off",
  "jwt-inspect": "key",
  "totp-generator": "clock",
  "text-redactor": "eye-off",

  // Everyday
  "unit-converter": "scale",
  "timezone-converter": "clock",
  "number-base-converter": "hash",
  "roman-numeral-converter": "type",
  "fuel-economy-converter": "compass",
  "typography-converter": "type",
  "date-difference": "clock",
  "age-calculator": "clock",
  "percentage-calculator": "calculator",
  "random-picker": "dice",
  "qr-generator": "qr",
  "qr-scanner": "qr",

  // Kitchen
  "recipe-scaler": "pot",
  "baking-pan-converter": "pot",
  "ingredient-converter": "scale",
  "coffee-ratio": "pot",
  "sourdough-hydration": "droplet",
  "pizza-dough": "pot",
  "brine-calculator": "droplet",
  "oven-temperature-converter": "flame",
  "cooking-time": "clock",
  "serving-planner": "pot",
  "grocery-scaler": "scale",
  "butter-converter": "scale",

  // Body
  "bmi-calculator": "pulse",
  "tdee-calculator": "flame",
  "macro-calculator": "pulse",
  "body-fat-calculator": "pulse",
  "pace-calculator": "pulse",
  "one-rep-max": "pulse",
  "sleep-calculator": "moon",
  "heart-rate-zones": "heart",
  "pregnancy-due-date": "heart",
  "water-intake": "droplet",
  "step-stride": "pulse",
  "waist-to-height": "ruler",
}

const categoryIcon = (tool: ToolManifest): IconName => {
  const icon = getCategory(tool.primaryCategory)?.icon
  return icon === undefined ? "file" : (icon as IconName)
}

export const toolIcon = (tool: ToolManifest): IconName =>
  TOOL_ICONS[tool.slug] ?? categoryIcon(tool)
