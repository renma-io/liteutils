import {
  TEXT_FORMAT_FOR_TOKEN,
  TEXT_LIKE_TOKENS,
  TOKEN_FOR_TEXT_FORMAT,
  type AcceptToken,
  type Port,
  type TextFormat,
} from "@liteutils/toolkit"
import type { RecipeStep } from "./recipe.ts"
import {
  LEGACY_TRANSFORM_IMPL,
  LEGACY_TRANSFORM_LABEL,
  LEGACY_TRANSFORM_TOOL,
  type FlowEntry,
} from "./types.ts"

/** What the first step receives (CONTRACTS §11.3). */
export type FlowInput =
  | { readonly type: "text" }
  | {
      readonly type: "files"
      readonly tokens: ReadonlyArray<AcceptToken>
      readonly count: number
    }
  | { readonly type: "none" }

export interface PlannedStep {
  readonly stepId: string
  readonly tool: string
  readonly impl: string
  readonly kind: FlowEntry["kind"]
  /** each: one run per item; all: one run with every item. */
  readonly mode: "each" | "all"
  readonly adapt: "none" | "text-to-file" | "file-to-text"
}

export type PlanIssueCode =
  | "incompatible"
  | "needs-input"
  | "first-only"
  | "unknown-tool"
  | "not-chainable"
  | "too-few"

export interface PlanIssue {
  readonly stepId: string
  readonly code: PlanIssueCode
  readonly message: string
  readonly fixes: ReadonlyArray<string>
}

export interface Plan {
  readonly steps: ReadonlyArray<PlannedStep>
  readonly issues: ReadonlyArray<PlanIssue>
  readonly output: Port
}

interface Connection {
  readonly adapt: PlannedStep["adapt"]
  readonly issue?: {
    readonly code: PlanIssueCode
    readonly message: string
  }
}

const inputPort = (input: FlowInput): Port => {
  switch (input.type) {
    case "text":
      // No formats means "any text".
      return { type: "text", formats: [] }
    case "files":
      return {
        type: "files",
        tokens: [...input.tokens],
        arity: input.count > 1 ? "many" : "one",
      }
    case "none":
      return { type: "none" }
  }
}

const inputCount = (input: FlowInput): number => {
  if (input.type === "files") return input.count
  return input.type === "text" ? 1 : 0
}

const formatSet = (port: Extract<Port, { type: "text" }>): ReadonlySet<TextFormat> =>
  new Set(port.formats)

const textFormatsFit = (
  left: Extract<Port, { type: "text" }>,
  right: Extract<Port, { type: "text" }>,
): boolean => {
  if (left.formats.length === 0 || right.formats.length === 0) return true
  const wanted = formatSet(right)
  return left.formats.some((format) => wanted.has(format))
}

const textToFileFits = (
  left: Extract<Port, { type: "text" }>,
  right: Extract<Port, { type: "files" }>,
): boolean => {
  if (right.tokens.includes("any")) return true
  const formats = left.formats.length === 0 ? (["text"] as const) : left.formats
  return formats.some((format) => right.tokens.includes(TOKEN_FOR_TEXT_FORMAT[format]))
}

const fileToTextFits = (left: Extract<Port, { type: "files" }>): boolean =>
  left.tokens.length > 0 && left.tokens.every((token) => TEXT_LIKE_TOKENS.includes(token))

const filesFit = (
  left: Extract<Port, { type: "files" }>,
  right: Extract<Port, { type: "files" }>,
): boolean =>
  left.tokens.includes("any") ||
  right.tokens.includes("any") ||
  left.tokens.some((token) => right.tokens.includes(token))

/**
 * Whether a connection is possible at all, ignoring fixes and the first-step
 * rule. Shared by `plan` and the fix search.
 */
const connect = (left: Port, right: Port): Connection => {
  if (right.type === "unknown" || left.type === "unknown") return { adapt: "none" }
  if (left.type === "none") {
    if (right.type === "none" || right.type === "text") return { adapt: "none" }
    return {
      adapt: "none",
      issue: { code: "needs-input", message: "This step needs files to start." },
    }
  }
  if (right.type === "none") {
    return { adapt: "none" }
  }
  if (left.type === "text" && right.type === "text") {
    return textFormatsFit(left, right)
      ? { adapt: "none" }
      : {
          adapt: "none",
          issue: {
            code: "incompatible",
            message: `It reads ${right.formats.join(" or ")} text.`,
          },
        }
  }
  if (left.type === "text" && right.type === "files") {
    return textToFileFits(left, right)
      ? { adapt: "text-to-file" }
      : {
          adapt: "none",
          issue: {
            code: "incompatible",
            message: `It takes ${right.tokens.join(", ")} files, but the previous step gives text.`,
          },
        }
  }
  if (left.type === "files" && right.type === "text") {
    return fileToTextFits(left)
      ? { adapt: "file-to-text" }
      : {
          adapt: "none",
          issue: {
            code: "incompatible",
            message: `It reads text, but the previous step gives ${left.tokens.join(", ")} files.`,
          },
        }
  }
  if (left.type === "files" && right.type === "files") {
    return filesFit(left, right)
      ? { adapt: "none" }
      : {
          adapt: "none",
          issue: {
            code: "incompatible",
            message: `It takes ${right.tokens.join(", ")}, but the previous step gives ${left.tokens.join(", ")}.`,
          },
        }
  }
  return { adapt: "none" }
}

const fixesFor = (left: Port, right: Port, exclude: string): ReadonlyArray<string> => {
  if (right.type === "unknown" || left.type === "unknown") return []
  const candidates: Array<FlowEntry> = []
  // The lookup is deliberately re-read for every connection, but the catalog
  // is tiny and eager; this stays a pure synchronous plan.
  const seen = new Set<string>()
  const consider = (entry: FlowEntry): void => {
    if (seen.has(entry.slug) || entry.slug === exclude || entry.io === null) return
    seen.add(entry.slug)
    const incoming = connect(left, entry.io.in)
    if (incoming.issue !== undefined) return
    const outgoing = connect(entry.io.out, right)
    if (outgoing.issue !== undefined) return
    candidates.push(entry)
  }
  // Entries are enumerated lazily by the caller's lookup only when it exposes
  // them; the planner's contract is a slug lookup, so bridging is offered from
  // the catalog only through the explicit `all` callback below.
  for (const entry of allEntries) consider(entry)
  return candidates
    .toSorted(
      (a, b) =>
        Number(b.featured) - Number(a.featured) ||
        Number(b.kind !== "legacy") - Number(a.kind !== "legacy") ||
        a.slug.localeCompare(b.slug),
    )
    .slice(0, 3)
    .map((entry) => entry.slug)
}

// The plan API stays `(slug) => entry`, as specified. The web catalog also
// installs its eager entries here so fixes can be offered without loading any
// implementation. Tests set this too.
let allEntries: ReadonlyArray<FlowEntry> = []

export const setPlannerEntries = (entries: ReadonlyArray<FlowEntry>): void => {
  allEntries = entries
}

const defaultMode = (port: Port, override: "each" | "all" | undefined): "each" | "all" => {
  if (override !== undefined) return override
  return port.type === "files" && port.arity === "many" ? "all" : "each"
}

const countAfter = (port: Port, mode: "each" | "all", before: number): number => {
  if (port.type === "none") return 0
  if (port.type === "unknown") return before
  // An `each` step runs once per input, so the item count carries through.
  // Only an `all` step collapses the flow back to one invocation.
  if (mode === "each") return Math.max(1, before)
  if (port.type === "text") return 1
  return port.arity === "one" ? 1 : Math.max(1, before)
}

const pseudoTransform = (_step: RecipeStep): FlowEntry => ({
  slug: LEGACY_TRANSFORM_TOOL,
  name: LEGACY_TRANSFORM_LABEL,
  impl: LEGACY_TRANSFORM_IMPL,
  kind: "legacy",
  accepts: [],
  featured: false,
  io: {
    in: { type: "text", formats: [] },
    out: { type: "text", formats: ["text"] },
  },
})

/**
 * Check a chain against the eager catalog. Pure and synchronous; the editor
 * calls it on every change and the engine refuses to run a plan with issues.
 */
export const plan = (
  steps: ReadonlyArray<RecipeStep>,
  lookup: (slug: string) => FlowEntry | undefined,
  input: FlowInput,
): Plan => {
  const issues: Array<PlanIssue> = []
  const planned: Array<PlannedStep> = []
  let left = inputPort(input)
  let count = inputCount(input)
  let leftName = "the input"
  let first = true

  for (const step of steps) {
    if (step.off === true) continue
    const entry = step.impl === LEGACY_TRANSFORM_IMPL ? pseudoTransform(step) : lookup(step.tool)
    const stepId = step.id
    if (entry === undefined) {
      issues.push({
        stepId,
        code: "unknown-tool",
        message: `Unknown tool “${step.tool}”. Remove it or replace it with a tool that exists.`,
        fixes: [],
      })
      left = { type: "unknown" }
      leftName = step.tool
      first = false
      continue
    }
    if (entry.io === null) {
      issues.push({
        stepId,
        code: "not-chainable",
        message: `“${entry.name}” cannot be chained in a recipe.`,
        fixes: [],
      })
      left = { type: "unknown" }
      leftName = entry.name
      first = false
      continue
    }

    const mode = defaultMode(entry.io.in, step.mode)
    let adapt: PlannedStep["adapt"] = "none"
    let compatible = true

    if (entry.io.in.type === "none" && !first) {
      issues.push({
        stepId,
        code: "first-only",
        message: `“${entry.name}” takes nothing, so it can only be the first step.`,
        fixes: [],
      })
      compatible = false
    } else {
      const connection = connect(left, entry.io.in)
      adapt = connection.adapt
      if (connection.issue !== undefined) {
        compatible = false
        issues.push({
          stepId,
          code: connection.issue.code,
          message: `${entry.name} takes ${describePort(entry.io.in)}, but ${leftName} gives ${describePort(left)}.`,
          fixes:
            connection.issue.code === "incompatible" ? fixesFor(left, entry.io.in, step.tool) : [],
        })
      }
    }

    if (mode === "all" && entry.acceptsMin !== undefined && count < entry.acceptsMin) {
      compatible = false
      issues.push({
        stepId,
        code: "too-few",
        message: `“${entry.name}” needs at least ${entry.acceptsMin} files, but only ${count} flow into it.`,
        fixes: [],
      })
    }

    planned.push({
      stepId,
      tool: entry.slug,
      impl: entry.impl,
      kind: entry.kind,
      mode,
      adapt: compatible ? adapt : "none",
    })
    left = entry.io.out
    leftName = entry.name
    count = countAfter(entry.io.out, mode, count)
    first = false
  }

  return { steps: planned, issues, output: left }
}

const describePort = (port: Port): string => {
  switch (port.type) {
    case "none":
      return "nothing"
    case "text":
      return port.formats.length === 0 ? "text" : `${port.formats.join(" or ")} text`
    case "files":
      return `${port.tokens.join(", ")} files`
    case "unknown":
      return "an unknown format"
  }
}

/** The format a text item needs when it becomes a file for a text→files step. */
export const tokenForFormat = (format: TextFormat): AcceptToken => TOKEN_FOR_TEXT_FORMAT[format]

/** The text format a file token becomes for a file→text step. */
export const formatForToken = (token: AcceptToken): TextFormat | undefined =>
  TEXT_FORMAT_FOR_TOKEN[token] ?? undefined
