import type {
  Category,
  CategoryId,
  LegacyDrawerId,
  ToolError,
  ToolManifest,
  ToolRunInput,
  ToolStreamEvent,
} from "@liteutils/domain"
import { CATEGORIES } from "@liteutils/domain"
import type { AcceptToken, Io, Port, TextFormat } from "@liteutils/toolkit"
import type { IndexEntry, IndexKind } from "./types.ts"
import rawIndex from "./generated/index.json"
import rawLegacyCompat from "./generated/legacy-compat.json"
import { TOOL_REGISTRY } from "./generated/registry.ts"
import type { ImplementationId } from "./generated/registry.ts"

interface LegacyCompatTool {
  readonly faq: ToolManifest["faq"]
  readonly relatedSlugs: ReadonlyArray<string>
  readonly fields: ReadonlyArray<readonly [string, ToolManifest["fields"][number]["type"]]>
}

/**
 * The compact frozen-manifest rows generated from `catalog.json`. The full
 * source is behind `@liteutils/tools-catalog/legacy`; this record keeps the
 * exact FAQ, related copy, field types and drawer in the eager shell while the
 * raw file stays out of the startup chunk.
 */
const LEGACY_COMPAT_TOOLS = new Map<string, LegacyCompatTool>()
for (const row of rawLegacyCompat as unknown as ReadonlyArray<
  readonly [string, string, string, string, string, LegacyDrawerId]
>) {
  const [slug, question, answer, related, fieldText] = row
  const fields =
    fieldText.length === 0
      ? []
      : fieldText.split("|").map((field) => {
          const colon = field.indexOf(":")
          return [field.slice(0, colon), field.slice(colon + 1)] as const
        })
  LEGACY_COMPAT_TOOLS.set(slug, {
    faq: { question, answer },
    relatedSlugs: related.length === 0 ? [] : related.split(","),
    fields: fields as ReadonlyArray<readonly [string, ToolManifest["fields"][number]["type"]]>,
  })
}

/** The ADR 0005 category list, in display order. */
export { CATEGORIES }
export const CATEGORY_BY_ID: ReadonlyMap<CategoryId, Category> = new Map(
  CATEGORIES.map((category) => [category.id, category]),
)

const DEFAULT_COMPUTE_IO: Io = {
  in: { type: "none" },
  out: { type: "text", formats: ["text"] },
}

const decodePort = (value: string): Port => {
  if (value === "n") return { type: "none" }
  if (value === "u") return { type: "unknown" }
  if (value.startsWith("t:")) {
    return {
      type: "text",
      formats: value.slice(2).length === 0 ? [] : (value.slice(2).split(",") as Array<TextFormat>),
    }
  }
  if (value.startsWith("f:")) {
    const [, tokens = "", arity = "one"] = value.split(":")
    return {
      type: "files",
      tokens: tokens.length === 0 ? [] : (tokens.split(",") as Array<AcceptToken>),
      arity: arity === "many" ? "many" : "one",
    }
  }
  return { type: "unknown" }
}

const decodeIo = (value: string): Io | null => {
  const [input, output] = value.split(">")
  return input === undefined || output === undefined
    ? null
    : { in: decodePort(input), out: decodePort(output) }
}

const ACCEPT_FOR_FORMAT: Readonly<Record<TextFormat, AcceptToken>> = {
  text: "text",
  json: "json",
  csv: "csv",
  tsv: "csv",
  markdown: "markdown",
  html: "text",
  xml: "text",
  yaml: "text",
  css: "text",
  js: "text",
  sql: "text",
  svg: "svg",
}

const acceptsFromIo = (io: Io | null): ReadonlyArray<AcceptToken> => {
  if (io === null) return []
  switch (io.in.type) {
    case "text":
      return io.in.formats.map((format) => ACCEPT_FOR_FORMAT[format])
    case "files":
      return io.in.tokens
    default:
      return []
  }
}

type RawIndexRow = ReadonlyArray<unknown>

const textAt = (row: RawIndexRow, index: number): string =>
  typeof row[index] === "string" ? (row[index] as string) : ""

const kindAt = (value: string): IndexKind => {
  switch (value) {
    case "":
      return "compute"
    case "j":
      return "job"
    case "w":
      return "workspace"
    case "r":
      return "recipe"
    default:
      return "legacy"
  }
}

const decodeRow = (row: RawIndexRow): IndexEntry => {
  const slug = textAt(row, 0)
  const kind = kindAt(textAt(row, 5))
  const category = textAt(row, 3) as CategoryId
  const ioField = textAt(row, 10)
  const io =
    ioField === ""
      ? kind === "compute"
        ? DEFAULT_COMPUTE_IO
        : null
      : ioField === "-"
        ? null
        : decodeIo(ioField)
  const acceptsField = textAt(row, 9)
  const accepts =
    acceptsField.length > 0 ? (acceptsField.split(",") as Array<AcceptToken>) : acceptsFromIo(io)
  const implField = textAt(row, 7)
  const iconField = textAt(row, 6)
  const alsoInField = textAt(row, 8)
  const legacyField = textAt(row, 13)
  const stepsField = textAt(row, 15)
  const primaryAction = textAt(row, 11)
  const acceptsMin = row[12]
  const keywords = textAt(row, 4)
  return {
    slug,
    name: textAt(row, 1),
    description: textAt(row, 2),
    category,
    alsoIn: alsoInField.length === 0 ? [] : (alsoInField.split(",") as Array<CategoryId>),
    keywords: keywords.length === 0 ? [] : keywords.split("|"),
    icon:
      iconField.length > 0
        ? (iconField as IndexEntry["icon"])
        : ((CATEGORY_BY_ID.get(category)?.icon as IndexEntry["icon"] | undefined) ?? "grid"),
    kind,
    impl: implField.length > 0 ? implField : kind === "recipe" ? "" : slug,
    ...(primaryAction.length === 0 ? {} : { primaryAction }),
    accepts,
    ...(typeof acceptsMin === "number" ? { acceptsMin } : {}),
    ...(legacyField.length === 0 ? {} : { legacySlugs: legacyField.split(",") }),
    featured: row[14] === 1,
    io,
    ...(stepsField.length === 0 ? {} : { steps: stepsField.split(",") }),
  }
}

/**
 * The generated eager index (CONTRACTS §7). It is the single source of truth
 * for slugs, names, categories, search and the planner. Recipes share the file
 * but never enter tool lookup, counts, ranking or the planner.
 */
export const CATALOG_INDEX: ReadonlyArray<IndexEntry> = (
  rawIndex as ReadonlyArray<RawIndexRow>
).map(decodeRow)
export const RECIPE_INDEX: ReadonlyArray<IndexEntry> = CATALOG_INDEX.filter(
  (entry) => entry.kind === "recipe",
)
export const TOOL_INDEX: ReadonlyArray<IndexEntry> = CATALOG_INDEX.filter(
  (entry) => entry.kind !== "recipe",
)
const RECIPE_BY_SLUG: ReadonlyMap<string, IndexEntry> = new Map(
  RECIPE_INDEX.map((entry) => [entry.slug, entry]),
)

/**
 * Old slug -> current slug for every implementation that declares a rename.
 * Legacy manifests can still mention an old slug in their related list, so the
 * compatibility rows below resolve those references instead of dropping them.
 */
const LEGACY_SLUG_TARGETS: ReadonlyMap<string, string> = new Map(
  TOOL_INDEX.flatMap((entry) =>
    (entry.legacySlugs ?? []).map((legacySlug) => [legacySlug, entry.slug] as const),
  ),
)

/**
 * A catalog row that keeps the legacy manifest fields beside the generated
 * index fields while both hosts coexist (ADR 0009). New entries that have no
 * frozen manifest get a small compatibility shell so the old pages and recipe
 * editor keep compiling; `legacyManifest` tells a host which case it has.
 */
export type CatalogTool = IndexEntry &
  ToolManifest & {
    readonly legacyManifest?: ToolManifest
  }

const legacyDrawerFor = (category: CategoryId): LegacyDrawerId => {
  const definition = CATEGORIES.find((candidate) => candidate.id === category)
  return definition?.legacyIds[0] ?? "paperwork"
}

const archetypeFor = (kind: IndexKind): ToolManifest["archetype"] => {
  switch (kind) {
    case "job":
      return "file-pipeline"
    case "workspace":
      return "studio"
    case "compute":
      return "calculator-generator"
    default:
      return "lookup"
  }
}

const inputModeFor = (entry: IndexEntry): ToolManifest["inputMode"] => {
  if (entry.kind === "job" || entry.kind === "workspace") return "files"
  return entry.accepts.length > 0 ? "text" : "none"
}

/**
 * A legacy-compatible shell for a new definition that no frozen manifest
 * covers yet. It is only a bridge for old callers; the real host reads the
 * generated implementation from the registry.
 */
const compatibilityManifest = (entry: IndexEntry): ToolManifest => {
  const drawer = legacyDrawerFor(entry.category)
  return {
    slug: entry.slug,
    name: entry.name,
    description: entry.description,
    example: entry.description,
    faq: { question: `What does ${entry.name} do?`, answer: entry.description },
    exampleInput: {},
    primaryCategory: drawer,
    categories: [drawer],
    keywords: [...entry.keywords],
    acceptMimes: [],
    acceptExtensions: [],
    engineId: "native",
    archetype: archetypeFor(entry.kind),
    inputMode: inputModeFor(entry),
    fields: [],
    capabilities: ["local-only"],
    seoTitle: `${entry.name} — Liteutils`,
    seoDescription: entry.description,
    relatedSlugs: [],
    featured: entry.featured,
  }
}

const legacyCompatFor = (entry: IndexEntry): LegacyCompatTool | undefined => {
  const direct = LEGACY_COMPAT_TOOLS.get(entry.slug)
  if (direct !== undefined) return direct
  const renamed = (entry.legacySlugs ?? []).find(
    (legacySlug) => LEGACY_COMPAT_TOOLS.get(legacySlug) !== undefined,
  )
  return renamed === undefined ? undefined : LEGACY_COMPAT_TOOLS.get(renamed)
}

const toCatalogTool = (entry: IndexEntry): CatalogTool => {
  const compat = legacyCompatFor(entry)
  const manifest = compatibilityManifest(entry)
  if (compat === undefined) return { ...manifest, ...entry }

  // The compact record carries the copy and field types the live pages use.
  // Keep the compatibility shell for the remaining manifest fields until
  // Phase 9 deletes the legacy path; no legacy-kind page is live.
  const fields = compat.fields.map(([id, type]) => ({ id, type, label: id }))
  const relatedSlugs = compat.relatedSlugs.map(
    (related) => LEGACY_SLUG_TARGETS.get(related) ?? related,
  )
  return {
    ...manifest,
    ...entry,
    faq: compat.faq,
    relatedSlugs,
    fields,
  }
}

/** Index-backed catalog rows. The name is kept for the existing web app. */
export const TOOL_MANIFESTS: ReadonlyArray<CatalogTool> = TOOL_INDEX.map(toCatalogTool)
export const TOOL_BY_SLUG: ReadonlyMap<string, CatalogTool> = new Map(
  TOOL_MANIFESTS.map((tool) => [tool.slug, tool]),
)
const TOOL_BY_LEGACY_SLUG: ReadonlyMap<string, CatalogTool> = new Map(
  TOOL_INDEX.flatMap((entry) => {
    const tool = TOOL_BY_SLUG.get(entry.slug)
    if (tool === undefined) return []
    return (entry.legacySlugs ?? []).map((legacySlug) => [legacySlug, tool] as const)
  }),
)

export const ALL_CATEGORY_SLUGS: ReadonlyArray<CategoryId> = CATEGORIES.map(
  (category) => category.id,
)
export const ALL_TOOL_SLUGS: ReadonlyArray<string> = TOOL_INDEX.map((entry) => entry.slug)
export const ALL_RECIPE_SLUGS: ReadonlyArray<string> = RECIPE_INDEX.map((entry) => entry.slug)

export const categoryHref = (category: CategoryId): string => `/category/${category}`
export const toolHref = (slug: string): string => `/tools/${slug}`
export const recipeHref = (slug: string): string => `/recipes/${slug}`

export const getCategory = (id: CategoryId): Category | undefined => CATEGORY_BY_ID.get(id)

export const getTool = (slug: string): CatalogTool | undefined =>
  TOOL_BY_SLUG.get(slug) ?? TOOL_BY_LEGACY_SLUG.get(slug)
export const getToolBySlug = getTool

/** A public built-in recipe from the eager index; never a tool lookup. */
export const getRecipe = (slug: string): IndexEntry | undefined => RECIPE_BY_SLUG.get(slug)

export const toolsByCategory = (category: CategoryId): ReadonlyArray<CatalogTool> =>
  TOOL_MANIFESTS.filter((tool) => tool.category === category || tool.alsoIn.includes(category))

export const relatedTools = (slug: string): ReadonlyArray<CatalogTool> => {
  const tool = getTool(slug)
  if (tool === undefined) return []
  if (tool.relatedSlugs.length > 0) {
    return tool.relatedSlugs.flatMap((related) => {
      const candidate = getTool(related)
      return candidate === undefined ? [] : [candidate]
    })
  }
  return TOOL_MANIFESTS.filter(
    (candidate) =>
      candidate.slug !== slug &&
      (candidate.category === tool.category || candidate.alsoIn.includes(tool.category)),
  ).slice(0, 3)
}

/**
 * The ⌘K palette searches the eager metadata index only. This is intentionally
 * synchronous: no chunk is fetched until the user picks a tool. The haystack
 * is built on demand instead of duplicating every name and description in a
 * second eager array.
 */
export const searchTools = (query: string, limit = 20): ReadonlyArray<CatalogTool> => {
  const tokens = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 0)

  const matches =
    tokens.length === 0
      ? TOOL_MANIFESTS
      : TOOL_MANIFESTS.filter((tool) => {
          const haystack = [
            tool.name,
            tool.slug,
            tool.description,
            tool.category,
            ...tool.alsoIn,
            ...tool.keywords,
          ]
            .join(" ")
            .toLowerCase()
          return tokens.every((token) => haystack.includes(token))
        })

  return [...matches]
    .toSorted((a, b) => Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name))
    .slice(0, limit)
}

const isImplementationId = (value: string): value is ImplementationId => value in TOOL_REGISTRY

/** Load a generated implementation through `generated/registry.ts`. */
export const loadImplementation = async (implementation: ImplementationId): Promise<unknown> => {
  const module = await TOOL_REGISTRY[implementation].load()
  return module.default
}

/** Load a non-legacy entry's implementation, or `undefined` for legacy tools. */
export const loadToolDefinition = async (slug: string): Promise<unknown> => {
  const entry = getTool(slug)
  if (entry === undefined || entry.kind === "legacy" || !isImplementationId(entry.impl)) {
    return undefined
  }
  return loadImplementation(entry.impl)
}

export { TOOL_REGISTRY }
export type { ImplementationId, IndexEntry, IndexKind }

export type {
  Category,
  CategoryId,
  FileArtifact,
  LegacyDrawerId,
  ToolManifest,
} from "@liteutils/domain"

export interface ToolModule {
  readonly slug: string
  readonly run: (input: ToolRunInput) => import("effect").Stream.Stream<ToolStreamEvent, ToolError>
}
