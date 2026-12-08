/**
 * The catalog generator (CONTRACTS §7).
 *
 * Loads every `packages/tools/src/<impl>/meta.ts`, combines its presets with
 * the frozen legacy `catalog.json`, validates the result, and writes:
 *
 *   packages/tools-catalog/src/generated/index.json
 *   packages/tools-catalog/src/generated/registry.ts
 *   apps/web/public/_redirects
 *   apps/web/public/sitemap.xml
 *   apps/web/public/robots.txt
 *
 * Run with `pnpm run catalog` (`pnpm catalog` is pnpm 12's own command);
 * `pnpm run catalog:check` regenerates into a temporary directory and fails
 * when the committed files differ. Node's built-in TypeScript stripping loads
 * both this script and the workspace `.ts` files (Phase 0.3), so no loader or
 * `vite-node` is needed.
 *
 * Generated files are never hand-edited. Static files are derived from the
 * same generated index; built-in recipes join them in Phase 6.8.
 */
import { existsSync } from "node:fs"
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { format as formatWithPrettier } from "prettier"
import {
  CATEGORIES,
  LEGACY_CATEGORY_MAP,
  isCategoryId,
  type CategoryId,
  type LegacyDrawerId,
  type ToolManifest,
} from "@liteutils/domain"
import {
  ICON_NAMES,
  TEXT_FORMAT_FOR_TOKEN,
  decodeValues,
  type AcceptToken,
  type Fields,
  type IconName,
  type Io,
  type Kind,
  type Port,
  type Preset,
  type TextFormat,
} from "@liteutils/toolkit"
import { plan, type FlowInput, type RecipeStep as FlowRecipeStep } from "@liteutils/flow"
import { BUILTIN_RECIPES, type BuiltinRecipeDefinition } from "@liteutils/recipes"
import { LEGACY_NAMES } from "./legacy-names.ts"
import { LEGACY_TOOL_ALIASES, staticFilesFor as renderStaticFiles } from "./static.ts"
import type { IndexEntry } from "../../packages/tools-catalog/src/types.ts"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const toolsRoot = path.join(root, "packages/tools/src")
const generatedDir = path.join(root, "packages/tools-catalog/src/generated")
const publicDir = path.join(root, "apps/web/public")
const legacyCatalogPath = path.join(root, "packages/tools-catalog/src/catalog.json")

export interface CatalogSummary {
  readonly pages: number
  readonly implementations: number
  readonly legacy: number
}

interface FileAcceptLike {
  readonly tokens: ReadonlyArray<AcceptToken>
  readonly mimes: ReadonlyArray<string>
  readonly extensions: ReadonlyArray<string>
  readonly multiple: boolean
  readonly min?: number
  readonly max?: number
}

interface ProducesLike {
  readonly type: "files" | "text"
  readonly tokens?: ReadonlyArray<AcceptToken>
  readonly arity?: "one" | "many"
  readonly format?: TextFormat
}

interface AnyMeta {
  readonly id: string
  readonly kind: Kind
  readonly icon: IconName
  readonly fields: Fields
  readonly presets: ReadonlyArray<Preset<Record<string, unknown>>>
  readonly version?: number
  readonly migrate?: unknown
  readonly legacyOptions?: unknown
  readonly chain?: false
  readonly accepts?: ReadonlyArray<AcceptToken> | FileAcceptLike
  readonly output?: TextFormat
  readonly primaryAction?: string
  readonly produces?: ProducesLike
}

export interface LoadedImplementation {
  readonly directory: string
  readonly meta: AnyMeta
}

export interface LegacyCatalog {
  readonly tools: ReadonlyArray<ToolManifest>
}

export interface BuildInput {
  readonly implementations: ReadonlyArray<LoadedImplementation>
  readonly legacyCatalog: LegacyCatalog
  readonly legacyNames: Readonly<Record<string, string>>
  /** Public built-in recipes; omitted by unit fixtures that only test tools. */
  readonly recipes?: ReadonlyArray<BuiltinRecipeDefinition>
}

/**
 * The slice of each frozen manifest the live app still needs after every page
 * has a native implementation. The full manifest stays in `catalog.json`
 * behind `@liteutils/tools-catalog/legacy`; this compact positional record
 * keeps the exact FAQ, related list, field types and drawer in the eager shell
 * without shipping the 317 KB source file.
 */
export type LegacyCompatRow = readonly [
  slug: string,
  question: string,
  answer: string,
  relatedSlugs: string,
  fields: string,
  drawer: LegacyDrawerId,
]

export interface LegacyCompat {
  readonly tools: ReadonlyArray<LegacyCompatRow>
}

export interface BuildResult {
  readonly entries: ReadonlyArray<IndexEntry>
  readonly registry: ReadonlyArray<string>
  readonly summary: CatalogSummary
  readonly redirects: ReadonlyMap<string, string>
  readonly legacyCompat: LegacyCompat
}

const CATEGORY_BY_ID = new Map<string, (typeof CATEGORIES)[number]>(
  CATEGORIES.map((category) => [category.id, category]),
)

const isIconName = (value: string): value is IconName =>
  (ICON_NAMES as ReadonlyArray<string>).includes(value)

const KIND_VALUES: ReadonlySet<string> = new Set(["compute", "job", "workspace"])

const TEXT_FORMATS: ReadonlySet<string> = new Set([
  "text",
  "json",
  "csv",
  "tsv",
  "markdown",
  "html",
  "xml",
  "yaml",
  "css",
  "js",
  "sql",
  "svg",
])

const ACCEPT_TOKEN_ORDER = [
  "image",
  "pdf",
  "video",
  "audio",
  "zip",
  "font",
  "svg",
  "csv",
  "json",
  "text",
  "markdown",
  "docx",
  "pptx",
  "any",
] as const satisfies ReadonlyArray<AcceptToken>

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u
const PLACEHOLDER_PATTERN = /coming soon|not implemented|\btodo\b|\bstub\b|lorem/iu
const DESCRIPTION_MIN = 20
const DESCRIPTION_MAX = 120

const fail = (message: string): never => {
  throw new Error(message)
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const requireRecord = (value: unknown, where: string): Readonly<Record<string, unknown>> =>
  isRecord(value) ? value : fail(`${where} must be an object.`)

const requireString = (value: unknown, where: string): string => {
  if (typeof value !== "string" || value.trim().length === 0) {
    fail(`${where} must be a non-empty string.`)
  }
  return value
}

const requireStringArray = (
  value: unknown,
  where: string,
  minimum: number,
): ReadonlyArray<string> => {
  if (!Array.isArray(value)) fail(`${where} must be an array of strings.`)
  if (value.length < minimum) fail(`${where} must have at least ${minimum} entries.`)
  return value.map((entry, index) => requireString(entry, `${where}[${index}]`))
}

const isAcceptToken = (value: string): value is AcceptToken =>
  (ACCEPT_TOKEN_ORDER as ReadonlyArray<string>).includes(value)

const requireAcceptTokens = (
  value: unknown,
  where: string,
  minimum: number,
): ReadonlyArray<AcceptToken> => {
  const tokens = requireStringArray(value, where, minimum)
  for (const token of tokens) {
    if (!isAcceptToken(token)) fail(`${where} has unknown token "${token}".`)
  }
  return tokens.filter(isAcceptToken)
}

const isTextFormat = (value: string): value is TextFormat => TEXT_FORMATS.has(value)

const requireBoolean = (value: unknown, where: string): boolean => {
  if (typeof value !== "boolean") fail(`${where} must be a boolean.`)
  return value
}

const requireSlug = (value: unknown, where: string): string => {
  const slug = requireString(value, where)
  if (!SLUG_PATTERN.test(slug)) {
    fail(`${where} "${slug}" must be a lowercase kebab-case slug.`)
  }
  return slug
}

const requireCategory = (value: unknown, where: string): CategoryId => {
  const category = requireString(value, where)
  if (!isCategoryId(category)) {
    fail(`${where} "${category}" is not a CategoryId from @liteutils/domain.`)
  }
  return category
}

const requireIcon = (value: unknown, where: string): IconName => {
  const icon = requireString(value, where)
  if (!isIconName(icon)) fail(`${where} "${icon}" is not an IconName.`)
  return icon
}

const requireDescription = (value: unknown, where: string): string => {
  const description = requireString(value, where)
  const length = description.length
  if (length < DESCRIPTION_MIN || length > DESCRIPTION_MAX) {
    fail(
      `${where} must be between ${DESCRIPTION_MIN} and ${DESCRIPTION_MAX} characters (got ${length}).`,
    )
  }
  return description
}

const collectCopy = (preset: Preset<Record<string, unknown>>): ReadonlyArray<string> => {
  const copy = preset.copy
  const faq = copy.faq.flatMap((entry) => [entry.q, entry.a])
  return [
    preset.name,
    preset.description,
    ...preset.keywords,
    ...(copy.howTo ?? []),
    ...(copy.example === undefined ? [] : [copy.example]),
    ...(preset.seo?.title === undefined ? [] : [preset.seo.title]),
    ...(preset.seo?.description === undefined ? [] : [preset.seo.description]),
    ...faq,
  ]
}

const validateCopy = (
  preset: Preset<Record<string, unknown>>,
  meta: AnyMeta,
  where: string,
): void => {
  if (!isRecord(preset.copy)) fail(`${where}.copy must be an object.`)
  if (!Array.isArray(preset.copy.faq) || preset.copy.faq.length < 1) {
    fail(`${where}.copy.faq must have at least one entry.`)
  }
  for (const [index, faq] of preset.copy.faq.entries()) {
    requireString(faq.q, `${where}.copy.faq[${index}].q`)
    requireString(faq.a, `${where}.copy.faq[${index}].a`)
  }
  if (preset.copy.howTo !== undefined) {
    if (!Array.isArray(preset.copy.howTo)) fail(`${where}.copy.howTo must be an array.`)
    if (preset.copy.howTo.length < 2 || preset.copy.howTo.length > 5) {
      fail(`${where}.copy.howTo must have between 2 and 5 steps.`)
    }
    preset.copy.howTo.forEach((step, index) => {
      requireString(step, `${where}.copy.howTo[${index}]`)
    })
  }
  if (preset.copy.example !== undefined) {
    requireString(preset.copy.example, `${where}.copy.example`)
  }
  if (preset.seo !== undefined) {
    requireRecord(preset.seo, `${where}.seo`)
    if (preset.seo.title !== undefined) requireString(preset.seo.title, `${where}.seo.title`)
    if (preset.seo.description !== undefined) {
      requireString(preset.seo.description, `${where}.seo.description`)
    }
  }
  const loremTool = /lorem/iu.test(meta.id) || /lorem/iu.test(preset.slug)
  if (!loremTool) {
    for (const text of collectCopy(preset)) {
      if (PLACEHOLDER_PATTERN.test(text)) {
        fail(`${where} contains placeholder copy: "${text}".`)
      }
    }
  }
}

const validatePresetValues = (
  fields: Fields,
  preset: Preset<Record<string, unknown>>,
  where: string,
): void => {
  for (const [kind, values] of [
    ["defaults", preset.defaults],
    ["locked", preset.locked],
  ] as const) {
    if (values === undefined) continue
    requireRecord(values, `${where}.${kind}`)
    for (const key of Object.keys(values)) {
      if (!Object.hasOwn(fields, key)) {
        fail(`${where}.${kind} names "${key}", which is not a field of the implementation.`)
      }
    }
  }

  const raw: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(fields)) raw[key] = field.default
  Object.assign(raw, preset.defaults ?? {}, preset.locked ?? {})
  const { issues } = decodeValues(fields, raw)
  if (issues.length > 0) {
    const detail = issues.map((issue) => `${issue.field}: ${issue.message}`).join("; ")
    fail(`${where} does not decode: ${detail}.`)
  }
}

const validateFileAccept = (value: unknown, where: string): FileAcceptLike => {
  const accept = requireRecord(value, where)
  const tokens = requireAcceptTokens(accept.tokens, `${where}.tokens`, 0)
  const mimes = requireStringArray(accept.mimes, `${where}.mimes`, 0)
  const extensions = requireStringArray(accept.extensions, `${where}.extensions`, 0)
  const multiple = requireBoolean(accept.multiple, `${where}.multiple`)
  if (accept.min !== undefined && (typeof accept.min !== "number" || accept.min < 0)) {
    fail(`${where}.min must be a non-negative number.`)
  }
  if (accept.max !== undefined && (typeof accept.max !== "number" || accept.max < 0)) {
    fail(`${where}.max must be a non-negative number.`)
  }
  return {
    tokens,
    mimes,
    extensions,
    multiple,
    ...(accept.min === undefined ? {} : { min: accept.min }),
    ...(accept.max === undefined ? {} : { max: accept.max }),
  }
}

const validateProduces = (value: unknown, where: string): ProducesLike => {
  const produces = requireRecord(value, where)
  if (produces.type === "text") {
    const format = requireString(produces.format, `${where}.format`)
    if (!isTextFormat(format)) fail(`${where}.format "${format}" is not a TextFormat.`)
    return { type: "text", format }
  }
  if (produces.type === "files") {
    const tokens = requireAcceptTokens(produces.tokens, `${where}.tokens`, 1)
    if (produces.arity !== "one" && produces.arity !== "many") {
      fail(`${where}.arity must be "one" or "many".`)
    }
    return { type: "files", tokens, arity: produces.arity }
  }
  return fail(`${where}.type must be "files" or "text".`)
}

const acceptsForMeta = (meta: AnyMeta, where: string): ReadonlyArray<AcceptToken> => {
  if (meta.kind === "compute") {
    if (meta.accepts === undefined) return []
    if (!Array.isArray(meta.accepts)) fail(`${where}.accepts must be an array for a compute tool.`)
    return requireAcceptTokens(meta.accepts, `${where}.accepts`, 0)
  }

  if (meta.accepts === undefined) {
    if (meta.kind === "job") fail(`${where}.accepts is required for a job.`)
    return []
  }
  const accept = validateFileAccept(meta.accepts, `${where}.accepts`)
  return [...accept.tokens]
}

const isPrimaryTextField = (field: Fields[string]): boolean =>
  field.type === "text" && field.primary === true

const primaryTextField = (fields: Fields): string | undefined => {
  for (const [key, field] of Object.entries(fields)) {
    if (isPrimaryTextField(field)) return key
  }
  return undefined
}

const textFormatsForAccepts = (accepts: ReadonlyArray<AcceptToken>): ReadonlyArray<TextFormat> => {
  const formats = new Set<TextFormat>()
  for (const token of accepts) {
    const format = TEXT_FORMAT_FOR_TOKEN[token]
    if (format !== null) formats.add(format)
  }
  return [...formats]
}

const portFromProduces = (produces: ProducesLike | undefined, where: string): Port => {
  if (produces === undefined) return fail(`${where} has no produces declaration.`)
  if (produces.type === "text") {
    if (produces.format === undefined) fail(`${where}.format is required for text output.`)
    return { type: "text", formats: [produces.format] }
  }
  const tokens = produces.tokens ?? []
  if (tokens.length === 0) fail(`${where}.tokens must not be empty.`)
  if (produces.arity !== "one" && produces.arity !== "many") {
    fail(`${where}.arity must be "one" or "many".`)
  }
  return { type: "files", tokens, arity: produces.arity }
}

/**
 * Derive the chain ports from a definition's meta (CONTRACTS §11.1). Nobody
 * writes `io` by hand: the generated index and the planner must agree.
 */
export const deriveIo = (
  meta: AnyMeta,
  accepts: ReadonlyArray<AcceptToken>,
  where = `implementation "${meta.id}"`,
): Io | null => {
  if (meta.chain === false) return null

  switch (meta.kind) {
    case "compute": {
      if (primaryTextField(meta.fields) === undefined) {
        return {
          in: { type: "none" },
          out:
            meta.output === undefined ? { type: "none" } : { type: "text", formats: [meta.output] },
        }
      }
      return {
        in: { type: "text", formats: textFormatsForAccepts(accepts) },
        out: { type: "text", formats: [meta.output ?? "text"] },
      }
    }
    case "job": {
      if (meta.accepts === undefined || Array.isArray(meta.accepts)) {
        fail(`${where}.accepts is required for a job.`)
      }
      return {
        in: {
          type: "files",
          tokens: accepts.length > 0 ? [...accepts] : ["any"],
          arity: meta.accepts.multiple ? "many" : "one",
        },
        out: portFromProduces(meta.produces, `${where}.produces`),
      }
    }
    case "workspace": {
      if (meta.produces === undefined) return null
      if (meta.accepts === undefined || Array.isArray(meta.accepts)) {
        fail(`${where}.accepts is required when a workspace has produces.`)
      }
      return {
        in: {
          type: "files",
          tokens: accepts.length > 0 ? [...accepts] : ["any"],
          arity: meta.accepts.multiple ? "many" : "one",
        },
        out: portFromProduces(meta.produces, `${where}.produces`),
      }
    }
    default:
      return fail(`${where}.kind must be compute, job or workspace.`)
  }
}

const validateMeta = (implementation: LoadedImplementation): void => {
  const { directory, meta } = implementation
  const where = `implementation "${directory}"`
  if (!isRecord(meta)) fail(`${where} must export a meta object.`)
  if (requireString(meta.id, `${where}.id`) !== directory) {
    fail(`${where}.id must equal the folder name.`)
  }
  if (typeof meta.kind !== "string" || !KIND_VALUES.has(meta.kind)) {
    fail(`${where}.kind must be compute, job or workspace.`)
  }
  requireIcon(meta.icon, `${where}.icon`)
  if (!isRecord(meta.fields)) fail(`${where}.fields must be an object.`)
  if (!Array.isArray(meta.presets) || meta.presets.length < 1) {
    fail(`${where}.presets must have at least one preset.`)
  }
  if (meta.version !== undefined && (!Number.isInteger(meta.version) || meta.version < 1)) {
    fail(`${where}.version must be a positive integer.`)
  }
  const chain: unknown = meta.chain
  if (chain !== undefined && chain !== false) {
    fail(`${where}.chain may only be false when set.`)
  }
  if (meta.migrate !== undefined && typeof meta.migrate !== "function") {
    fail(`${where}.migrate must be a function.`)
  }
  if (meta.legacyOptions !== undefined && typeof meta.legacyOptions !== "function") {
    fail(`${where}.legacyOptions must be a function.`)
  }
  if (meta.output !== undefined) {
    if (typeof meta.output !== "string" || !TEXT_FORMATS.has(meta.output)) {
      fail(`${where}.output must be a TextFormat.`)
    }
  }

  if (meta.kind === "job") {
    if (!isRecord(meta.accepts)) fail(`${where}.accepts is required for a job.`)
    validateFileAccept(meta.accepts, `${where}.accepts`)
    requireString(meta.primaryAction, `${where}.primaryAction`)
    validateProduces(meta.produces, `${where}.produces`)
  }
  if (meta.kind === "workspace" && meta.accepts !== undefined) {
    validateFileAccept(meta.accepts, `${where}.accepts`)
  }
  if (meta.kind === "workspace" && meta.produces !== undefined) {
    if (!isRecord(meta.accepts)) {
      fail(`${where}.accepts is required when a workspace declares produces.`)
    }
    validateFileAccept(meta.accepts, `${where}.accepts`)
    validateProduces(meta.produces, `${where}.produces`)
  }
  acceptsForMeta(meta, where)
}

const iconForCategory = (categoryId: CategoryId): IconName => {
  const category = CATEGORY_BY_ID.get(categoryId)
  if (category === undefined) fail(`Unknown category "${categoryId}" while choosing an icon.`)
  return requireIcon(category.icon, `category "${categoryId}".icon`)
}

const categoryForLegacyDrawer = (drawer: LegacyDrawerId, slug: string): CategoryId => {
  const category = LEGACY_CATEGORY_MAP[drawer]
  if (category === undefined) fail(`Legacy tool "${slug}" has unknown drawer "${drawer}".`)
  return category
}

const unique = <T>(values: ReadonlyArray<T>): ReadonlyArray<T> => [...new Set(values)]

const MIME_TOKENS: ReadonlyArray<readonly [string, AcceptToken]> = [
  ["*/*", "any"],
  ["application/octet-stream", "any"],
  ["application/pdf", "pdf"],
  ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "docx"],
  ["application/vnd.openxmlformats-officedocument.presentationml.presentation", "pptx"],
  ["application/zip", "zip"],
  ["application/x-zip-compressed", "zip"],
  ["application/json", "json"],
  ["application/ld+json", "json"],
  ["text/csv", "csv"],
  ["text/tab-separated-values", "csv"],
  ["text/markdown", "markdown"],
  ["image/svg+xml", "svg"],
]

const EXTENSION_TOKENS: Readonly<Record<string, AcceptToken>> = {
  ".pdf": "pdf",
  ".docx": "docx",
  ".pptx": "pptx",
  ".png": "image",
  ".jpg": "image",
  ".jpeg": "image",
  ".webp": "image",
  ".avif": "image",
  ".bmp": "image",
  ".tif": "image",
  ".tiff": "image",
  ".heic": "image",
  ".svg": "svg",
  ".mp4": "video",
  ".webm": "video",
  ".mov": "video",
  ".mkv": "video",
  ".avi": "video",
  ".mp3": "audio",
  ".wav": "audio",
  ".m4a": "audio",
  ".ogg": "audio",
  ".flac": "audio",
  ".aac": "audio",
  ".zip": "zip",
  ".csv": "csv",
  ".json": "json",
  ".md": "markdown",
  ".markdown": "markdown",
  ".txt": "text",
  ".log": "text",
  ".sql": "text",
  ".html": "text",
  ".htm": "text",
  ".css": "text",
  ".js": "text",
  ".ts": "text",
  ".xml": "text",
  ".yaml": "text",
  ".yml": "text",
  ".ttf": "font",
  ".otf": "font",
  ".woff": "font",
  ".woff2": "font",
  ".enc": "any",
}

const tokenForMime = (mime: string): AcceptToken | undefined => {
  const value = mime.trim().toLowerCase()
  for (const [prefix, token] of MIME_TOKENS) {
    if (value === prefix) return token
  }
  if (value.startsWith("image/")) return "image"
  if (value.startsWith("video/")) return "video"
  if (value.startsWith("audio/")) return "audio"
  if (value.startsWith("font/")) return "font"
  if (value.startsWith("text/")) return "text"
  return undefined
}

const SAMPLE_TOKENS: Readonly<Record<string, AcceptToken>> = {
  pdf: "pdf",
  image: "image",
  audio: "audio",
  video: "video",
  zip: "zip",
  text: "text",
  csv: "csv",
  json: "json",
  encrypted: "any",
  qr: "image",
}

/**
 * The file kinds a legacy page accepts, derived from the frozen manifest's
 * input mode and accept lists. The old drawer defaults put a bare wildcard MIME
 * on text-only pages, so a text page with no concrete type accepts no files.
 */
export const legacyAccepts = (manifest: ToolManifest): ReadonlyArray<AcceptToken> => {
  if (manifest.inputMode === "none") return []

  const tokens = new Set<AcceptToken>()
  for (const mime of manifest.acceptMimes) {
    const token = tokenForMime(mime)
    if (token !== undefined) tokens.add(token)
  }
  const acceptsImages = manifest.acceptMimes.some((mime) => mime.startsWith("image/"))
  const acceptsVideos = manifest.acceptMimes.some((mime) => mime.startsWith("video/"))
  for (const extension of manifest.acceptExtensions) {
    const normalized = extension.toLowerCase()
    if (normalized === ".gif") {
      // A GIF is an image in the image drawer and a clip in the media drawer.
      if (acceptsImages) tokens.add("image")
      if (acceptsVideos) tokens.add("video")
      if (!acceptsImages && !acceptsVideos) tokens.add("image")
      continue
    }
    const token = EXTENSION_TOKENS[normalized]
    if (token !== undefined) tokens.add(token)
  }
  if (tokens.size === 0 && manifest.sample !== undefined) {
    const token = SAMPLE_TOKENS[manifest.sample]
    if (token !== undefined) tokens.add(token)
  }

  if (manifest.inputMode === "text" && tokens.size === 1 && tokens.has("any")) return []
  return ACCEPT_TOKEN_ORDER.filter((token) => tokens.has(token))
}

/**
 * Derive the ports of a frozen legacy tool. Its `out` stays `unknown` until a
 * port supplies a typed replacement, so the planner lets old steps through and
 * the run checks them. File tools take every staged item at once, matching the
 * old recipe runner, so `arity` is `many`.
 */
export const legacyIo = (manifest: ToolManifest): Io => {
  const accepts = legacyAccepts(manifest)
  const filesPort = (): Port => ({
    type: "files",
    tokens: accepts.length > 0 ? [...accepts] : ["any"],
    arity: "many",
  })
  const textPort = (): Port => ({
    type: "text",
    formats: textFormatsForAccepts(accepts),
  })
  const out: Port = { type: "unknown" }
  switch (manifest.inputMode) {
    case "none":
      return { in: { type: "none" }, out }
    case "text":
      return { in: textPort(), out }
    case "files":
      return { in: accepts.length > 0 ? filesPort() : { type: "none" }, out }
    case "files+text":
      return { in: accepts.length > 0 ? filesPort() : textPort(), out }
    default:
      return { in: { type: "none" }, out }
  }
}

const claimSlug = (claims: Map<string, string>, slug: string, owner: string): void => {
  const existing = claims.get(slug)
  if (existing !== undefined) {
    fail(`slug "${slug}" from ${owner} collides with ${existing}.`)
  }
  claims.set(slug, owner)
}

const validateLegacyCatalog = (
  catalog: LegacyCatalog,
  legacyNames: Readonly<Record<string, string>>,
): ReadonlyArray<ToolManifest> => {
  if (!Array.isArray(catalog.tools)) fail("catalog.json must have a tools array.")
  const tools = catalog.tools
  const slugs = new Set<string>()
  for (const [index, tool] of tools.entries()) {
    const where = `catalog.json tools[${index}]`
    if (!isRecord(tool)) fail(`${where} must be an object.`)
    const slug = requireSlug(tool.slug, `${where}.slug`)
    if (slugs.has(slug)) fail(`catalog.json has duplicate legacy slug "${slug}".`)
    slugs.add(slug)
    requireString(tool.name, `${where}.name`)
    requireDescription(tool.description, `${where}.description`)
    if (!isRecord(tool.faq)) fail(`${where}.faq must be an object.`)
    requireString(tool.faq.question, `${where}.faq.question`)
    requireString(tool.faq.answer, `${where}.faq.answer`)
    if (!Array.isArray(tool.keywords)) fail(`${where}.keywords must be an array.`)
    if (!Array.isArray(tool.categories) || tool.categories.length < 1) {
      fail(`${where}.categories must have at least one drawer.`)
    }
    if (!tool.categories.includes(tool.primaryCategory)) {
      fail(`${where}.primaryCategory must be in categories.`)
    }
    categoryForLegacyDrawer(tool.primaryCategory, slug)
    if (tool.inputMode !== "none" && !Array.isArray(tool.acceptMimes)) {
      fail(`${where}.acceptMimes must be an array.`)
    }
    if (tool.inputMode !== "none" && !Array.isArray(tool.acceptExtensions)) {
      fail(`${where}.acceptExtensions must be an array.`)
    }
    const name = legacyNames[slug]
    if (name === undefined) {
      fail(`legacy-names.ts is missing "${slug}"; add its inventory name before generating.`)
    }
    requireString(name, `legacy-names.ts["${slug}"]`)
  }
  for (const slug of Object.keys(legacyNames)) {
    if (!slugs.has(slug)) {
      fail(`legacy-names.ts has "${slug}", which is not in the frozen catalog.json.`)
    }
  }
  return tools
}

const legacyEntry = (tool: ToolManifest, name: string, category: CategoryId): IndexEntry => {
  const alsoIn = unique(
    tool.categories
      .map((drawer) => categoryForLegacyDrawer(drawer, tool.slug))
      .filter((mapped) => mapped !== category),
  )
  const loremTool = /lorem/iu.test(tool.slug)
  if (!loremTool) {
    const copy = [name, tool.description, tool.faq.question, tool.faq.answer, ...tool.keywords]
    for (const text of copy) {
      if (PLACEHOLDER_PATTERN.test(text)) {
        fail(`legacy tool "${tool.slug}" contains placeholder copy: "${text}".`)
      }
    }
  }
  return {
    slug: tool.slug,
    name,
    description: tool.description,
    category,
    alsoIn,
    keywords: [...tool.keywords],
    icon: iconForCategory(category),
    kind: "legacy",
    impl: "legacy",
    accepts: [...legacyAccepts(tool)],
    featured: tool.featured,
    io: legacyIo(tool),
  }
}

const RECIPE_DELIVER_VALUES: ReadonlySet<string> = new Set([
  "auto",
  "zip",
  "files",
  "desk",
  "folder",
])
const RECIPE_NAMING_PLACEHOLDERS: ReadonlySet<string> = new Set(["name", "ext", "index", "date"])
const RESERVED_RECIPE_SLUGS: ReadonlySet<string> = new Set(["new", "edit", "mine"])

const requireRecipeOutput = (
  recipe: BuiltinRecipeDefinition,
  where: string,
): { readonly naming: string; readonly deliver: "auto" | "zip" | "files" | "desk" | "folder" } => {
  const raw = recipe.output
  if (raw === undefined) return { naming: "{name}.{ext}", deliver: "auto" }
  requireRecord(raw, `${where}.output`)
  const naming =
    raw.naming === undefined ? "{name}.{ext}" : requireString(raw.naming, `${where}.output.naming`)
  for (const match of naming.matchAll(/\{([^}]+)\}/gu)) {
    const placeholder = match[1] ?? ""
    if (!RECIPE_NAMING_PLACEHOLDERS.has(placeholder)) {
      fail(`${where}.output.naming has unknown placeholder "{${placeholder}}".`)
    }
  }
  const deliver =
    raw.deliver === undefined ? "auto" : requireString(raw.deliver, `${where}.output.deliver`)
  if (!RECIPE_DELIVER_VALUES.has(deliver)) {
    fail(`${where}.output.deliver "${deliver}" is not a recipe delivery mode.`)
  }
  return {
    naming,
    deliver: deliver as "auto" | "zip" | "files" | "desk" | "folder",
  }
}

const validateRecipeCopy = (recipe: BuiltinRecipeDefinition, where: string): void => {
  if (!isRecord(recipe.copy)) fail(`${where}.copy must be an object.`)
  const howTo = recipe.copy.howTo
  if (!Array.isArray(howTo) || howTo.length < 2 || howTo.length > 5) {
    fail(`${where}.copy.howTo must have between 2 and 5 steps.`)
  }
  howTo.forEach((step, index) => requireString(step, `${where}.copy.howTo[${index}]`))
  if (!Array.isArray(recipe.copy.faq) || recipe.copy.faq.length < 1) {
    fail(`${where}.copy.faq must have at least one entry.`)
  }
  for (const [index, faq] of recipe.copy.faq.entries()) {
    requireString(faq.q, `${where}.copy.faq[${index}].q`)
    requireString(faq.a, `${where}.copy.faq[${index}].a`)
  }
  if (recipe.copy.example !== undefined) {
    requireString(recipe.copy.example, `${where}.copy.example`)
  }
  const copy = [
    recipe.name,
    recipe.description,
    ...recipe.keywords,
    ...howTo,
    ...(recipe.copy.example === undefined ? [] : [recipe.copy.example]),
    ...recipe.copy.faq.flatMap((entry) => [entry.q, entry.a]),
  ]
  for (const text of copy) {
    if (PLACEHOLDER_PATTERN.test(text)) {
      fail(`${where} contains placeholder copy: "${text}".`)
    }
  }
}

const validateAsk = (
  ask: unknown,
  fields: Fields,
  locked: ReadonlySet<string>,
  where: string,
): void => {
  if (ask === undefined) return
  if (!Array.isArray(ask)) fail(`${where}.ask must be an array of field ids.`)
  const seen = new Set<string>()
  for (const [index, raw] of ask.entries()) {
    const key = requireString(raw, `${where}.ask[${index}]`)
    if (seen.has(key)) fail(`${where}.ask repeats "${key}".`)
    seen.add(key)
    const field = fields[key]
    if (field === undefined) fail(`${where}.ask names "${key}", which is not a field of the step.`)
    if (locked.has(key)) fail(`${where}.ask names "${key}", which the preset locks.`)
    if (field.type === "text" && field.primary === true) {
      fail(`${where}.ask names the primary text field "${key}"; that value comes from the flow.`)
    }
  }
}

const validateNativeRecipeStep = (
  step: BuiltinRecipeDefinition["steps"][number],
  entry: IndexEntry,
  implementation: LoadedImplementation,
  preset: Preset<Record<string, unknown>>,
  where: string,
): void => {
  if (step.allowLegacy !== undefined) {
    fail(`${where}.allowLegacy is only valid for a frozen legacy tool.`)
  }
  if (entry.io === null) fail(`${where} uses “${step.tool}”, which is not chainable.`)
  const values = step.values ?? {}
  requireRecord(values, `${where}.values`)
  const fields = implementation.meta.fields
  const locked = new Set(Object.keys(preset.locked ?? {}))
  for (const key of Object.keys(values)) {
    if (!Object.hasOwn(fields, key)) {
      fail(`${where}.values names "${key}", which is not a field of "${step.tool}".`)
    }
    if (locked.has(key)) fail(`${where}.values names locked field "${key}".`)
  }
  const raw: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(fields)) raw[key] = field.default
  Object.assign(raw, preset.defaults ?? {}, values, preset.locked ?? {})
  const { issues } = decodeValues(fields, raw)
  if (issues.length > 0) {
    const detail = issues.map((issue) => `${issue.field}: ${issue.message}`).join("; ")
    fail(`${where}.values do not decode: ${detail}.`)
  }
  if (step.mode !== undefined && step.mode !== "each" && step.mode !== "all") {
    fail(`${where}.mode must be "each" or "all".`)
  }
  validateAsk(step.ask, fields, locked, where)
}

const validateLegacyRecipeStep = (
  step: BuiltinRecipeDefinition["steps"][number],
  manifest: ToolManifest | undefined,
  where: string,
): void => {
  if (step.allowLegacy !== true) {
    fail(
      `${where} uses legacy tool “${step.tool}”; only a built-in recipe with allowLegacy: true may do that.`,
    )
  }
  if (manifest === undefined) fail(`${where} has no frozen legacy manifest for “${step.tool}”.`)
  const values = step.values
  if (!isRecord(values)) fail(`${where}.values must be a complete string record for a legacy step.`)
  const fields = manifest.fields
  const fieldIds = new Set(fields.map((field) => field.id))
  for (const key of Object.keys(values)) {
    if (!fieldIds.has(key)) {
      fail(`${where}.values names "${key}", which is not a field of frozen tool “${step.tool}”.`)
    }
  }
  const locked = new Set<string>()
  for (const field of fields) {
    if (!Object.hasOwn(values, field.id)) {
      fail(`${where}.values must set every legacy field, including "${field.id}".`)
    }
    const value = values[field.id]
    if (typeof value !== "string") {
      fail(`${where}.values["${field.id}"] must be a string for a legacy step.`)
    }
    switch (field.type) {
      case "checkbox":
        if (value !== "true" && value !== "false") {
          fail(`${where}.values["${field.id}"] must be "true" or "false".`)
        }
        break
      case "number":
      case "range": {
        const number = Number.parseFloat(value)
        if (!Number.isFinite(number)) {
          fail(`${where}.values["${field.id}"] must be a number for a legacy step.`)
        }
        if (field.min !== undefined && number < field.min) {
          fail(`${where}.values["${field.id}"] is below the legacy minimum ${field.min}.`)
        }
        if (field.max !== undefined && number > field.max) {
          fail(`${where}.values["${field.id}"] is above the legacy maximum ${field.max}.`)
        }
        break
      }
      case "select":
        if (!(field.options ?? []).some((option) => option.value === value)) {
          fail(`${where}.values["${field.id}"] is not one of the legacy choices.`)
        }
        break
      case "color":
        if (!/^#[0-9a-f]{3,8}$/iu.test(value)) {
          fail(`${where}.values["${field.id}"] must be a CSS hex colour.`)
        }
        break
      default:
        break
    }
  }
  const fieldsByName = Object.fromEntries(
    fields.map((field) => [
      field.id,
      { type: field.type === "textarea" ? "text" : field.type, label: field.label } as const,
    ]),
  ) as unknown as Fields
  validateAsk(step.ask, fieldsByName, locked, where)
  if (step.mode !== undefined && step.mode !== "each" && step.mode !== "all") {
    fail(`${where}.mode must be "each" or "all".`)
  }
}

const recipeInput = (port: Port, entry: IndexEntry): FlowInput => {
  switch (port.type) {
    case "none":
      return { type: "none" }
    case "text":
      return { type: "text" }
    case "files":
      return {
        type: "files",
        tokens: [...port.tokens],
        count: Math.max(1, entry.acceptsMin ?? 1),
      }
    default:
      return { type: "none" }
  }
}

const recipeEntry = (
  recipe: BuiltinRecipeDefinition,
  {
    entryBySlug,
    implementationBySlug,
    presetBySlug,
    manifestBySlug,
  }: {
    readonly entryBySlug: ReadonlyMap<string, IndexEntry>
    readonly implementationBySlug: ReadonlyMap<string, LoadedImplementation>
    readonly presetBySlug: ReadonlyMap<string, Preset<Record<string, unknown>>>
    readonly manifestBySlug: ReadonlyMap<string, ToolManifest>
  },
): IndexEntry => {
  const where = `recipe "${recipe.slug}"`
  requireSlug(recipe.slug, `${where}.slug`)
  if (RESERVED_RECIPE_SLUGS.has(recipe.slug)) {
    fail(`${where}.slug "${recipe.slug}" is reserved by a recipe route.`)
  }
  requireString(recipe.name, `${where}.name`)
  requireDescription(recipe.description, `${where}.description`)
  const category = requireCategory(recipe.category, `${where}.category`)
  requireStringArray(recipe.keywords, `${where}.keywords`, 3)
  if (recipe.featured !== undefined) requireBoolean(recipe.featured, `${where}.featured`)
  validateRecipeCopy(recipe, where)
  requireRecipeOutput(recipe, where)
  if (!Array.isArray(recipe.steps) || recipe.steps.length < 1) {
    fail(`${where}.steps must have at least one step.`)
  }

  const first = recipe.steps[0]
  if (first === undefined) fail(`${where}.steps must have at least one step.`)
  const firstEntry = entryBySlug.get(first.tool)
  if (firstEntry === undefined) fail(`${where}.steps[0] names unknown tool “${first.tool}”.`)
  if (firstEntry.io === null)
    fail(`${where}.steps[0] uses “${first.tool}”, which is not chainable.`)

  for (const [index, step] of recipe.steps.entries()) {
    const stepWhere = `${where}.steps[${index}]`
    const entry = entryBySlug.get(step.tool)
    if (entry === undefined) fail(`${stepWhere} names unknown tool “${step.tool}”.`)
    if (entry.kind === "recipe") fail(`${stepWhere} cannot use another recipe.`)
    if (entry.kind === "legacy") {
      validateLegacyRecipeStep(step, manifestBySlug.get(step.tool), stepWhere)
      continue
    }
    const implementation = implementationBySlug.get(entry.impl)
    const preset = presetBySlug.get(entry.slug)
    if (implementation === undefined || preset === undefined) {
      fail(`${stepWhere} points at a preset the generator did not load.`)
    }
    validateNativeRecipeStep(step, entry, implementation, preset, stepWhere)
  }

  const flowSteps: ReadonlyArray<FlowRecipeStep> = recipe.steps.map((step, index) => {
    const entry = entryBySlug.get(step.tool)
    return {
      id: `${recipe.slug}-${index + 1}`,
      tool: step.tool,
      impl: entry?.kind === "legacy" ? "legacy" : (entry?.impl ?? step.tool),
      v: 1,
      values: { ...step.values },
      ...(step.mode === undefined ? {} : { mode: step.mode }),
      ...(step.ask === undefined ? {} : { ask: [...step.ask] }),
    }
  })
  const planned = plan(
    flowSteps,
    (slug) => entryBySlug.get(slug),
    recipeInput(firstEntry.io.in, firstEntry),
  )
  if (planned.issues.length > 0) {
    const detail = planned.issues
      .map((issue) => `${issue.stepId}: ${issue.code}: ${issue.message}`)
      .join("; ")
    fail(`${where} does not plan: ${detail}.`)
  }

  return {
    slug: recipe.slug,
    name: recipe.name,
    description: recipe.description,
    category,
    alsoIn: [],
    keywords: [...recipe.keywords],
    icon: firstEntry.icon,
    kind: "recipe",
    impl: "",
    accepts: [...firstEntry.accepts],
    featured: recipe.featured ?? false,
    io: { in: firstEntry.io.in, out: planned.output },
    steps: recipe.steps.map((step) => step.tool),
  }
}

/**
 * Validate and combine one entry per new preset plus every legacy page that no
 * new preset replaces. Pure: the CLI supplies the loaded metas, the frozen
 * catalog and the plain-name map.
 */
export const buildEntries = ({
  implementations,
  legacyCatalog,
  legacyNames,
  recipes = [],
}: BuildInput): BuildResult => {
  const sortedImplementations = [...implementations].toSorted((left, right) =>
    left.directory < right.directory ? -1 : left.directory > right.directory ? 1 : 0,
  )
  const implementationIds = new Set<string>()
  for (const implementation of sortedImplementations) {
    if (implementationIds.has(implementation.directory)) {
      fail(`implementation "${implementation.directory}" was loaded twice.`)
    }
    implementationIds.add(implementation.directory)
    validateMeta(implementation)
  }

  const claims = new Map<string, string>()
  const redirects = new Map<string, string>()
  const names = new Map<string, string>()
  const presets: Array<{
    readonly meta: AnyMeta
    readonly preset: Preset<Record<string, unknown>>
    readonly accepts: ReadonlyArray<AcceptToken>
  }> = []

  for (const implementation of sortedImplementations) {
    const { meta } = implementation
    for (const [index, preset] of meta.presets.entries()) {
      const where = `preset "${meta.id}"[${index}]`
      requireSlug(preset.slug, `${where}.slug`)
      const name = requireString(preset.name, `${where}.name`)
      const owner = names.get(name)
      if (owner !== undefined) fail(`${where} name "${name}" is also used by ${owner}.`)
      names.set(name, where)

      requireDescription(preset.description, `${where}.description`)
      const category = requireCategory(preset.category, `${where}.category`)
      if (preset.alsoIn !== undefined) {
        if (!Array.isArray(preset.alsoIn)) fail(`${where}.alsoIn must be an array.`)
        const seen = new Set<string>()
        for (const [position, alsoIn] of preset.alsoIn.entries()) {
          const mapped = requireCategory(alsoIn, `${where}.alsoIn[${position}]`)
          if (mapped === category) fail(`${where}.alsoIn must not repeat its primary category.`)
          if (seen.has(mapped)) fail(`${where}.alsoIn has duplicate category "${mapped}".`)
          seen.add(mapped)
        }
      }
      const keywords = requireStringArray(preset.keywords, `${where}.keywords`, 3)
      if (keywords.some((keyword) => keyword.includes("|"))) {
        fail(`${where}.keywords must not contain the "|" catalog separator.`)
      }
      if (preset.icon !== undefined) requireIcon(preset.icon, `${where}.icon`)
      if (preset.featured !== undefined) {
        requireBoolean(preset.featured, `${where}.featured`)
      }
      if (preset.legacySlugs !== undefined) {
        requireStringArray(preset.legacySlugs, `${where}.legacySlugs`, 0)
      }
      validateCopy(preset, meta, where)
      validatePresetValues(meta.fields, preset, where)

      claimSlug(claims, preset.slug, `preset ${meta.id}/${preset.slug}`)
      presets.push({ meta, preset, accepts: acceptsForMeta(meta, `implementation "${meta.id}"`) })
    }
  }

  for (const { meta, preset } of presets) {
    for (const legacySlug of preset.legacySlugs ?? []) {
      requireSlug(legacySlug, `preset "${preset.slug}".legacySlugs`)
      claimSlug(claims, legacySlug, `legacySlugs of ${meta.id}/${preset.slug}`)
      redirects.set(legacySlug, preset.slug)
    }
  }

  const entries: Array<IndexEntry> = presets.map(({ meta, preset, accepts }) => ({
    slug: preset.slug,
    name: preset.name,
    description: preset.description,
    category: preset.category,
    alsoIn: [...(preset.alsoIn ?? [])],
    keywords: [...preset.keywords],
    icon: preset.icon === undefined ? meta.icon : preset.icon,
    kind: meta.kind,
    impl: meta.id,
    ...(meta.kind === "job" && meta.primaryAction !== undefined
      ? { primaryAction: meta.primaryAction }
      : {}),
    accepts: [...accepts],
    ...(meta.kind !== "compute" && !Array.isArray(meta.accepts) && meta.accepts?.min !== undefined
      ? { acceptsMin: meta.accepts.min }
      : {}),
    ...((preset.legacySlugs?.length ?? 0) > 0
      ? { legacySlugs: [...(preset.legacySlugs ?? [])] }
      : {}),
    featured: preset.featured ?? false,
    io: deriveIo(meta, accepts, `preset "${preset.slug}"`),
  }))

  const legacyTools = validateLegacyCatalog(legacyCatalog, legacyNames)
  const manifestBySlug = new Map(legacyTools.map((tool) => [tool.slug, tool]))
  let legacyCount = 0
  for (const tool of legacyTools) {
    if (claims.has(tool.slug)) continue
    const name = legacyNames[tool.slug]
    if (name === undefined) fail(`legacy-names.ts is missing "${tool.slug}".`)
    const existingName = names.get(name)
    if (existingName !== undefined) {
      fail(`legacy tool "${tool.slug}" name "${name}" is also used by ${existingName}.`)
    }
    names.set(name, `legacy tool "${tool.slug}"`)
    const category = categoryForLegacyDrawer(tool.primaryCategory, tool.slug)
    entries.push(legacyEntry(tool, name, category))
    legacyCount += 1
  }

  const entryBySlug = new Map(entries.map((entry) => [entry.slug, entry]))
  const implementationBySlug = new Map(
    sortedImplementations.map((implementation) => [implementation.directory, implementation]),
  )
  const presetBySlug = new Map(presets.map(({ preset }) => [preset.slug, preset] as const))
  const recipeNames = new Set<string>()
  for (const recipe of recipes) {
    requireSlug(recipe.slug, `recipe "${recipe.slug}".slug`)
    if (claims.has(recipe.slug) || entryBySlug.has(recipe.slug)) {
      fail(`recipe "${recipe.slug}" collides with a catalog page.`)
    }
    if (recipeNames.has(recipe.name)) fail(`recipe name "${recipe.name}" is used twice.`)
    recipeNames.add(recipe.name)
    const entry = recipeEntry(recipe, {
      entryBySlug,
      implementationBySlug,
      presetBySlug,
      manifestBySlug,
    })
    entries.push(entry)
    entryBySlug.set(entry.slug, entry)
  }

  entries.sort((left, right) => (left.slug < right.slug ? -1 : left.slug > right.slug ? 1 : 0))
  const slugs = new Set<string>()
  for (const entry of entries) {
    if (slugs.has(entry.slug)) fail(`generated index has duplicate slug "${entry.slug}".`)
    slugs.add(entry.slug)
  }
  for (const [from, to] of redirects) {
    if (!slugs.has(to)) fail(`legacySlug redirect "${from}" points at missing slug "${to}".`)
  }

  const legacyCompat: LegacyCompat = {
    tools: legacyTools.map(
      (tool) =>
        [
          tool.slug,
          tool.faq.question,
          tool.faq.answer,
          tool.relatedSlugs.join(","),
          tool.fields.map((field) => `${field.id}:${field.type}`).join("|"),
          tool.primaryCategory,
        ] as const,
    ),
  }

  return {
    entries,
    registry: sortedImplementations.map((implementation) => implementation.directory),
    summary: {
      pages: entries.length,
      implementations: sortedImplementations.length,
      legacy: legacyCount,
    },
    redirects,
    legacyCompat,
  }
}

const readImplementations = async (): Promise<ReadonlyArray<LoadedImplementation>> => {
  const directoryEntries = await readdir(toolsRoot, { withFileTypes: true }).catch((cause) => {
    const message = cause instanceof Error ? cause.message : String(cause)
    return fail(`cannot read ${toolsRoot}: ${message}`)
  })
  const implementationDirs = directoryEntries
    .filter(
      (entry) => entry.isDirectory() && !entry.name.startsWith("_") && !entry.name.startsWith("."),
    )
    .map((entry) => entry.name)
    .toSorted()

  const implementations: Array<LoadedImplementation> = []
  for (const directory of implementationDirs) {
    const directoryPath = path.join(toolsRoot, directory)
    const metaPath = path.join(directoryPath, "meta.ts")
    const indexPath = path.join(directoryPath, "index.ts")
    const hasMeta = existsSync(metaPath)
    const hasIndex = existsSync(indexPath)
    if (!hasMeta && !hasIndex) continue
    if (!hasMeta) fail(`implementation "${directory}" has index.ts but no meta.ts.`)
    if (!hasIndex) fail(`implementation "${directory}" has meta.ts but no index.ts.`)

    const module = (await import(pathToFileURL(metaPath).href)) as { readonly meta?: AnyMeta }
    if (module.meta === undefined) {
      fail(`implementation "${directory}" must export "meta" from meta.ts.`)
    }
    implementations.push({ directory, meta: module.meta })
  }
  return implementations
}

const readLegacyCatalog = async (): Promise<LegacyCatalog> => {
  let raw: unknown
  try {
    raw = JSON.parse(await readFile(legacyCatalogPath, "utf8"))
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause)
    return fail(`cannot read ${legacyCatalogPath}: ${message}`)
  }
  if (!isRecord(raw)) fail("catalog.json must be an object.")
  if (!Array.isArray(raw.tools)) fail("catalog.json must have a tools array.")
  return { tools: raw.tools as ReadonlyArray<ToolManifest> }
}

export const buildCatalog = async (): Promise<BuildResult> => {
  const implementations = await readImplementations()
  const legacyCatalog = await readLegacyCatalog()
  const result = buildEntries({
    implementations,
    legacyCatalog,
    legacyNames: LEGACY_NAMES,
    recipes: BUILTIN_RECIPES,
  })
  const slugs = new Set(result.entries.map((entry) => entry.slug))
  for (const [alias, target] of Object.entries(LEGACY_TOOL_ALIASES)) {
    if (!slugs.has(target)) {
      fail(`legacy tool redirect "${alias}" points at missing slug "${target}".`)
    }
  }
  return result
}

const GENERATED_FILES = ["index.json", "search.json", "legacy-compat.json", "registry.ts"] as const

const renderRegistry = async (implementations: ReadonlyArray<string>): Promise<string> => {
  const source = [
    "/**",
    " * Generated by scripts/catalog/build.ts. Do not edit.",
    " *",
    " * One entry per implementation. `meta` is the eager build-time metadata used",
    " * by recipes and migration; `load` is the implementation module.",
    " */",
    "export const TOOL_REGISTRY = {",
    ...implementations.map((id) =>
      [
        `  ${JSON.stringify(id)}: {`,
        `    meta: () => import(${JSON.stringify(`@liteutils/tools/${id}/meta`)}),`,
        `    load: () => import(${JSON.stringify(`@liteutils/tools/${id}`)}),`,
        "  },",
      ].join("\n"),
    ),
    "} as const",
    "",
    "export type ImplementationId = keyof typeof TOOL_REGISTRY",
    "",
  ].join("\n")
  return formatWithPrettier(source, {
    parser: "typescript",
    printWidth: 100,
    semi: false,
    singleQuote: false,
    trailingComma: "all",
  })
}

const hasDefaultTextOutput = (io: Io | null): boolean =>
  io !== null &&
  io.out.type === "text" &&
  io.out.formats.length === 1 &&
  io.out.formats[0] === "text"

const sameFormats = (left: ReadonlyArray<TextFormat>, right: ReadonlyArray<TextFormat>): boolean =>
  left.length === right.length && left.every((format, index) => format === right[index])

/**
 * Compute entries whose ports are fully derivable from `kind`, `accepts` and
 * the default text output. The importer rebuilds these below, saving the
 * repeated `io` object in the eager catalog.
 */
const hasDerivableComputeIo = (entry: IndexEntry): boolean => {
  if (entry.kind !== "compute" || !hasDefaultTextOutput(entry.io)) return false
  return entry.io?.in.type === "none" && entry.accepts.length === 0
}

const encodePort = (port: Port): string => {
  switch (port.type) {
    case "none":
      return "n"
    case "unknown":
      return "u"
    case "text":
      return `t:${port.formats.join(",")}`
    case "files":
      return `f:${port.tokens.join(",")}:${port.arity}`
  }
}

const encodeIo = (io: Io): string => `${encodePort(io.in)}>${encodePort(io.out)}`

const sameStrings = (left: ReadonlyArray<string>, right: ReadonlyArray<string>): boolean =>
  left.length === right.length && left.every((value, index) => value === right[index])

/** Accept tokens are usually the same as the input port's decoded tokens. */
const acceptsForIo = (io: string): ReadonlyArray<string> => {
  const [input] = io.split(">")
  if (input === undefined) return []
  if (input.startsWith("t:")) {
    const formats = input
      .slice(2)
      .split(",")
      .filter((format) => format.length > 0)
    return formats.map((format) => TEXT_FORMAT_FOR_TOKEN[format as TextFormat] ?? format)
  }
  if (input.startsWith("f:")) {
    return (input.split(":")[1] ?? "").split(",").filter((token) => token.length > 0)
  }
  return []
}

const kindCode = (entry: IndexEntry): string => {
  switch (entry.kind) {
    case "compute":
      return ""
    case "job":
      return "j"
    case "workspace":
      return "w"
    case "recipe":
      return "r"
    default:
      return "l"
  }
}

/**
 * Positional rows remove the repeated JSON keys from the eager index. Every
 * default that can be derived from the category, kind, slug or ports is left
 * empty and rebuilt by @liteutils/tools-catalog at import time.
 */
const compactIndexRow = (entry: IndexEntry): ReadonlyArray<unknown> => {
  const ioField = hasDerivableComputeIo(entry) ? "" : entry.io === null ? "-" : encodeIo(entry.io)
  const acceptsField =
    entry.accepts.length === 0 ||
    (ioField !== "" &&
      ioField !== "-" &&
      entry.kind !== "recipe" &&
      sameStrings(entry.accepts, acceptsForIo(ioField)))
      ? ""
      : entry.accepts.join(",")
  const row: Array<unknown> = [
    entry.slug,
    entry.name,
    entry.description,
    entry.category,
    // Keywords live in the lazy search index. Keeping the column empty keeps
    // the positional row schema stable for the frozen decoders.
    "",
    kindCode(entry),
    entry.icon === iconForCategory(entry.category) ? "" : entry.icon,
    entry.impl === entry.slug ? "" : entry.impl,
    entry.alsoIn.join(","),
    acceptsField,
    ioField,
    entry.primaryAction ?? "",
    entry.acceptsMin === 1 ? "" : (entry.acceptsMin ?? ""),
    (entry.legacySlugs ?? []).join(","),
    entry.featured ? 1 : "",
    (entry.steps ?? []).join(","),
  ]
  while (row.length > 4 && row[row.length - 1] === "") row.pop()
  return row
}

const renderIndex = async (entries: ReadonlyArray<IndexEntry>): Promise<string> =>
  // One positional row per line keeps the eager catalog small without making
  // a catalog change rewrite the whole file. The row schema is decoded in
  // @liteutils/tools-catalog.
  `[\n${entries.map((entry) => JSON.stringify(compactIndexRow(entry))).join(",\n")}\n]\n`

const renderLegacyCompat = async (legacyCompat: LegacyCompat): Promise<string> =>
  `[\n${legacyCompat.tools.map((row) => JSON.stringify(row)).join(",\n")}\n]\n`

/**
 * The lazy search index. One `[slug, keywords]` row per catalog page, keyed by
 * slug rather than array position so a generator change cannot silently pair
 * the wrong keywords with a page. The eager index keeps the empty keyword
 * column for compatibility with the positional row schema.
 */
const renderSearch = async (entries: ReadonlyArray<IndexEntry>): Promise<string> =>
  `[\n${entries
    .filter((entry) => entry.keywords.length > 0)
    .map((entry) => JSON.stringify([entry.slug, entry.keywords.join("|")]))
    .join(",\n")}\n]\n`

const filesFor = async (result: BuildResult): Promise<ReadonlyMap<string, string>> =>
  new Map([
    ["index.json", await renderIndex(result.entries)],
    ["search.json", await renderSearch(result.entries)],
    ["legacy-compat.json", await renderLegacyCompat(result.legacyCompat)],
    ["registry.ts", await renderRegistry(result.registry)],
  ])

/** Static files belong to the catalog generator and are checked with it. */
export const staticFilesFor = (result: BuildResult): ReadonlyMap<string, string> =>
  renderStaticFiles(result.entries, result.redirects)

const writeGenerated = async (
  directory: string,
  files: ReadonlyMap<string, string>,
): Promise<void> => {
  await mkdir(directory, { recursive: true })
  const existing = await readdir(directory, { withFileTypes: true }).catch(() => [])
  const expected = new Set(files.keys())
  for (const entry of existing) {
    if (entry.isFile() && !expected.has(entry.name)) {
      await rm(path.join(directory, entry.name), { force: true })
    }
  }
  for (const file of GENERATED_FILES) {
    const content = files.get(file)
    if (content === undefined) fail(`generator did not produce ${file}.`)
    await writeFile(path.join(directory, file), content)
  }
}

const writeStatic = async (files: ReadonlyMap<string, string>): Promise<void> => {
  await mkdir(publicDir, { recursive: true })
  for (const [file, content] of files) {
    await writeFile(path.join(publicDir, file), content)
  }
}

const checkGenerated = async (files: ReadonlyMap<string, string>): Promise<void> => {
  const temporary = await mkdtemp(path.join(tmpdir(), "liteutils-catalog-"))
  try {
    await writeGenerated(temporary, files)
    const stale: Array<string> = []
    for (const file of GENERATED_FILES) {
      const expected = files.get(file)
      if (expected === undefined) fail(`generator did not produce ${file}.`)
      const actual = await readFile(path.join(generatedDir, file), "utf8").catch(() => undefined)
      if (actual !== expected) stale.push(file)
    }
    const existing = await readdir(generatedDir, { withFileTypes: true }).catch(() => [])
    for (const entry of existing) {
      if (entry.isFile() && !files.has(entry.name)) stale.push(entry.name)
    }
    if (stale.length > 0) {
      fail(
        `generated catalog is stale: ${[...new Set(stale)].toSorted().join(", ")}. ` +
          "Run `pnpm run catalog` and commit the generated files.",
      )
    }
  } finally {
    await rm(temporary, { recursive: true, force: true })
  }
}

const checkStatic = async (files: ReadonlyMap<string, string>): Promise<void> => {
  const stale: Array<string> = []
  for (const [file, expected] of files) {
    const actual = await readFile(path.join(publicDir, file), "utf8").catch(() => undefined)
    if (actual !== expected) stale.push(file)
  }
  if (stale.length > 0) {
    fail(
      `generated catalog is stale: ${[...new Set(stale)].toSorted().join(", ")}. ` +
        "Run `pnpm run catalog` and commit the generated files.",
    )
  }
}

const summaryLine = (summary: CatalogSummary, recipes: number): string =>
  `pages ${summary.pages} · implementations ${summary.implementations} · legacy ${summary.legacy} · recipes ${recipes}`

const main = async (): Promise<void> => {
  const check = process.argv.includes("--check")
  const result = await buildCatalog()
  const files = await filesFor(result)
  const staticFiles = staticFilesFor(result)
  if (check) {
    await checkGenerated(files)
    await checkStatic(staticFiles)
  } else {
    await writeGenerated(generatedDir, files)
    await writeStatic(staticFiles)
  }
  console.log(
    summaryLine(result.summary, result.entries.filter((entry) => entry.kind === "recipe").length),
  )
}

const isMain =
  process.argv[1] !== undefined &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url

if (isMain) {
  main().catch((cause: unknown) => {
    const message = cause instanceof Error ? cause.message : String(cause)
    console.error(`catalog: ${message}`)
    process.exitCode = 1
  })
}
