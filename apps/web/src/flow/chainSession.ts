import {
  DEFAULT_OUTPUT,
  extensionForFormat,
  plan,
  type FlowInput,
  type Recipe,
  type RecipeStep,
} from "@liteutils/flow"
import { toText, type Port, type Result, type TextFormat } from "@liteutils/toolkit"
import { TOOL_INDEX, getTool, type IndexEntry } from "@liteutils/tools-catalog"
import { readRecipesV2, writeRecipesV2 } from "../recipeStore.ts"
import {
  chainStepFor,
  ensureChainStep,
  pushChainStep,
  readChainSession,
  type ChainFile,
  type ChainKind,
  type ChainStepInput,
  type ChainStaged,
} from "./chainStorage.ts"

export type ChainTargetInput =
  | {
      readonly ok: true
      readonly type: "text"
      readonly staged: ChainStaged
      readonly text: string
      readonly format: TextFormat
    }
  | {
      readonly ok: true
      readonly type: "files"
      readonly files: ReadonlyArray<File>
      readonly format: TextFormat
    }
  | { readonly ok: false; readonly message: string }

const isSuggestable = (entry: IndexEntry): boolean =>
  entry.kind !== "recipe" && entry.io !== null && entry.io.in.type !== "none"

const asFlowInput = (out: Port): FlowInput => {
  switch (out.type) {
    case "text":
      return { type: "text" }
    case "files":
      return { type: "files", tokens: out.tokens, count: out.arity === "many" ? 2 : 1 }
    case "none":
      return { type: "none" }
    case "unknown":
      return { type: "files", tokens: ["any"], count: 2 }
  }
}

const probeStep = (entry: IndexEntry): RecipeStep => ({
  id: `chain-probe-${entry.slug}`,
  tool: entry.slug,
  impl: entry.impl,
  v: 1,
  values: {},
})

/**
 * Whether the planner accepts the previous result port as this tool's input.
 * Unknown (legacy) outputs fit anything except a first-only step.
 */
export const chainFits = (out: Port | null, target: IndexEntry): boolean => {
  if (out === null || !isSuggestable(target)) return false
  if (out.type === "unknown") return target.io?.in.type !== "none"
  return plan([probeStep(target)], getTool, asFlowInput(out)).issues.length === 0
}

/**
 * Follow counts from built-in recipes (CONTRACTS §11.6). Phase 6.8 installs
 * them; until then the featured flag and the same category rank the row.
 */
let followCounts: ReadonlyMap<string, number> = new Map()

export const setChainFollowCounts = (counts: ReadonlyMap<string, number>): void => {
  followCounts = counts
}

export const chainSuggestions = (
  out: Port | null,
  exclude: string,
  limit = 4,
  category?: string,
): ReadonlyArray<IndexEntry> =>
  TOOL_INDEX.filter((entry) => entry.slug !== exclude && chainFits(out, entry))
    .toSorted((a, b) => {
      const follows =
        (followCounts.get(`${exclude}>${b.slug}`) ?? 0) -
        (followCounts.get(`${exclude}>${a.slug}`) ?? 0)
      if (follows !== 0) return follows
      const featured = Number(b.featured) - Number(a.featured)
      if (featured !== 0) return featured
      const sameCategory =
        Number(category !== undefined && b.category === category) -
        Number(category !== undefined && a.category === category)
      if (sameCategory !== 0) return sameCategory
      const legacy = Number(a.kind === "legacy") - Number(b.kind === "legacy")
      if (legacy !== 0) return legacy
      return a.name.localeCompare(b.name)
    })
    .slice(0, limit)

/** The output format of a tool, used to name a text-to-file handoff. */
export const chainOutputFormat = (
  entry: IndexEntry | undefined,
  fallback: TextFormat = "text",
): TextFormat => {
  const out = entry?.io?.out
  return out?.type === "text" ? (out.formats[0] ?? fallback) : fallback
}

const mimeForFormat = (format: TextFormat): string => {
  switch (format) {
    case "json":
      return "application/json"
    case "csv":
      return "text/csv"
    case "tsv":
      return "text/tab-separated-values"
    case "markdown":
      return "text/markdown"
    case "html":
      return "text/html"
    case "xml":
      return "application/xml"
    case "yaml":
      return "text/yaml"
    case "css":
      return "text/css"
    case "js":
      return "text/javascript"
    case "sql":
      return "application/sql"
    case "svg":
      return "image/svg+xml"
    default:
      return "text/plain"
  }
}

const filesFromResult = (result: Result): ReadonlyArray<File> =>
  result.blocks.flatMap((block) =>
    block.kind !== "file"
      ? []
      : [
          block.data instanceof File
            ? block.data
            : new File([block.data], block.name, { type: block.mime }),
        ],
  )

/**
 * Turn a result into what the chosen next tool takes. Text targets receive a
 * staged text; file targets get the result files, or the primary text as a
 * file named after the produced format (the planner's `text-to-file`).
 */
export const chainHandoffFor = (
  targetSlug: string,
  result: Result,
  format: TextFormat,
): ChainTargetInput => {
  const target = getTool(targetSlug)
  if (target === undefined) return { ok: false, message: `Unknown tool “${targetSlug}”.` }
  if (!isSuggestable(target)) {
    return { ok: false, message: `“${target.name}” cannot start from this result.` }
  }
  const text = result.primaryText ?? toText(result)
  if (target.io?.in.type !== "files") {
    if (text.trim().length === 0) {
      return { ok: false, message: `“${target.name}” needs text, but this result has none.` }
    }
    return {
      ok: true,
      type: "text",
      staged: { type: "text", text, format },
      text,
      format,
    }
  }
  const files = filesFromResult(result)
  if (files.length > 0) return { ok: true, type: "files", files, format }
  if (text.trim().length === 0) {
    return { ok: false, message: `“${target.name}” needs a file, but this result has none.` }
  }
  const extension = extensionForFormat(format)
  return {
    ok: true,
    type: "files",
    files: [new File([text], `result.${extension}`, { type: mimeForFormat(format) })],
    format,
  }
}

const targetMeta = (
  target: IndexEntry,
): {
  readonly tool: string
  readonly name: string
  readonly impl: string
  readonly kind: ChainKind
  readonly v: number
} => ({
  tool: target.slug,
  name: target.name,
  impl: target.impl,
  kind:
    target.kind === "legacy"
      ? "legacy"
      : target.kind === "job"
        ? "job"
        : target.kind === "workspace"
          ? "workspace"
          : "compute",
  v: 1,
})

/** Push the next step and stage its input after the planner accepts it. */
export const chooseChainTarget = (
  from: ChainStepInput,
  targetSlug: string,
  staged?: ChainStaged,
): { readonly ok: true } | { readonly ok: false; readonly message: string } => {
  const target = getTool(targetSlug)
  if (target === undefined) return { ok: false, message: `Unknown tool “${targetSlug}”.` }
  const fromEntry = getTool(from.tool)
  if (
    fromEntry?.io?.out !== undefined &&
    fromEntry.io.out.type !== "unknown" &&
    !chainFits(fromEntry.io.out, target)
  ) {
    return { ok: false, message: `“${target.name}” does not fit after “${from.name}”.` }
  }
  pushChainStep(from, targetMeta(target), staged)
  return { ok: true }
}

export const chainStepInput = (
  entry: IndexEntry,
  values: Readonly<Record<string, unknown>>,
  version = 1,
): ChainStepInput => ({
  tool: entry.slug,
  name: entry.name,
  impl: entry.impl,
  kind:
    entry.kind === "legacy"
      ? "legacy"
      : entry.kind === "job"
        ? "job"
        : entry.kind === "workspace"
          ? "workspace"
          : "compute",
  v: version,
  values,
})

const firstInput = (steps: ReadonlyArray<RecipeStep>): FlowInput => {
  const first = steps[0]
  const entry = first === undefined ? undefined : getTool(first.tool)
  switch (entry?.io?.in.type) {
    case "text":
      return { type: "text" }
    case "files":
      return { type: "files", tokens: entry.io.in.tokens, count: 2 }
    case "none":
      return { type: "none" }
    default:
      return { type: "text" }
  }
}

export const chainPlan = () => {
  const steps: ReadonlyArray<RecipeStep> = (readChainSession()?.steps ?? []).map((step) => ({
    id: step.id,
    tool: step.tool,
    impl: step.impl,
    v: step.v,
    values: { ...step.values },
  }))
  return { steps, plan: plan(steps, getTool, firstInput(steps)) }
}

const uniqueRecipeName = (base: string, taken: ReadonlySet<string>): string => {
  const clean = base.trim().length === 0 ? "Recorded chain" : base.trim()
  if (!taken.has(clean)) return clean
  let index = 2
  while (taken.has(`${clean} ${index}`)) index += 1
  return `${clean} ${index}`
}

export interface ChainSaveResult {
  readonly ok: boolean
  readonly recipe?: Recipe
  readonly message: string
}

/**
 * Save the session's steps with their typed values as a v2 user recipe. The
 * id is new, the name is unique, and text values are stored locally exactly as
 * the chain recorder saw them.
 */
export const saveChainAsRecipe = (): ChainSaveResult => {
  const session = readChainSession()
  if (session === null || session.steps.length === 0) {
    return { ok: false, message: "Chain a tool first, then save it as a recipe." }
  }
  const { plan: planned } = chainPlan()
  const issue = planned.issues[0]
  if (issue !== undefined) return { ok: false, message: issue.message }

  const existing = readRecipesV2()
  const now = Date.now()
  const name = uniqueRecipeName(
    session.steps.map((step) => step.name).join(" → "),
    new Set(existing.map((recipe) => recipe.name)),
  )
  const recipe: Recipe = {
    schema: 2,
    id: crypto.randomUUID(),
    name,
    description: `Recorded from ${session.steps.map((step) => step.name).join(" → ")}.`,
    steps: session.steps.map((step) => ({
      id: step.id,
      tool: step.tool,
      impl: step.impl,
      v: step.v,
      values: { ...step.values },
    })),
    output: { ...DEFAULT_OUTPUT },
    origin: "user",
    createdAt: now,
    updatedAt: now,
  }
  writeRecipesV2([...existing, recipe])
  return { ok: true, recipe, message: `Saved “${name}” to Recipes.` }
}

/** Whether the active page already has its step in the session. */
export const chainActive = (slug: string): boolean => chainStepFor(slug) !== undefined

/** Record the current page before save or a handoff, creating a one-step chain. */
export const ensureChainCurrent = (input: ChainStepInput): void => {
  ensureChainStep(input)
}

export const chainFilesFromWorkspace = (
  files: ReadonlyArray<{
    readonly id: string
    readonly name: string
    readonly size: number
    readonly mime: string
    readonly lastModified: number
  }>,
): ReadonlyArray<ChainFile> =>
  files.map((file) => ({
    id: file.id,
    name: file.name,
    size: file.size,
    mime: file.mime,
    lastModified: file.lastModified,
  }))
