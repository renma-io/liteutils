import { Schema } from "effect"
import {
  RecipeOutput,
  RecipeSchema,
  RecipeStepSchema,
  plan,
  type FlowEntry,
  type Plan,
  type PlannedStep,
  type RecipeStep,
} from "@liteutils/flow"

/**
 * The persisted shape of a stack (CONTRACTS §11.7). The queue machine, the
 * store and the future tray/detail pages share these schemas so a persisted
 * record cannot drift from the actor's context shape.
 */
export const StackItemStatus = Schema.Literals([
  "queued",
  "running",
  "done",
  "failed",
  "interrupted",
  "skipped",
  "cancelled",
])
export type StackItemStatus = typeof StackItemStatus.Type

export const StackOutput = Schema.Struct({
  path: Schema.String,
  size: Schema.Finite,
  mime: Schema.String,
})
export type StackOutput = typeof StackOutput.Type

export const StackItem = Schema.Struct({
  id: Schema.String,
  path: Schema.String,
  size: Schema.Finite,
  status: StackItemStatus,
  step: Schema.Finite,
  pct: Schema.Finite,
  error: Schema.optional(Schema.String),
  outputs: Schema.Array(StackOutput),
})
export type StackItem = typeof StackItem.Type

export const StackSource = Schema.Union([
  Schema.Struct({
    type: Schema.Literal("tool"),
    step: RecipeStepSchema,
  }),
  Schema.Struct({
    type: Schema.Literal("recipe"),
    recipe: RecipeSchema,
  }),
])
export type StackSource = typeof StackSource.Type

export const StackRecord = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  source: StackSource,
  delivery: RecipeOutput,
  fanIn: Schema.Literals(["stop", "skip-failed"]),
  status: Schema.Literals(["running", "paused", "done", "cancelled"]),
  createdAt: Schema.Finite,
  settledAt: Schema.optional(Schema.Finite),
  items: Schema.Array(StackItem),
  combined: Schema.optional(StackItem),
})
export type StackRecord = typeof StackRecord.Type

/** One unit the queue can hand to a lane. */
export const RunUnit = Schema.Struct({
  stackId: Schema.String,
  itemId: Schema.String,
  mode: Schema.Literals(["item", "combined"]),
  /** The bytes a memory-guard check charges for this unit. */
  bytes: Schema.Finite,
  /** Inputs a combined tail consumes; one id for a per-item run. */
  survivorIds: Schema.Array(Schema.String),
})
export type RunUnit = typeof RunUnit.Type

export type StackLookup = (slug: string) => FlowEntry | undefined

export interface StackFlowPlan {
  readonly plan: Plan
  readonly steps: ReadonlyArray<RecipeStep>
  readonly prefix: ReadonlyArray<PlannedStep>
  readonly tail: ReadonlyArray<PlannedStep>
  readonly tailStart: number
  readonly values: ReadonlyMap<string, Readonly<Record<string, unknown>>>
  readonly issue: string | null
}

const sourceSteps = (stack: StackRecord): ReadonlyArray<RecipeStep> =>
  stack.source.type === "tool"
    ? [stack.source.step]
    : stack.source.recipe.steps.filter((step) => step.off !== true)

/**
 * Plan one stack. A stack can use a single tool or a whole recipe; the first
 * `all` step is the fan-in boundary: everything before it runs per input, and
 * the remainder runs once when every input has settled.
 */
export const planStack = (stack: StackRecord, lookup: StackLookup): StackFlowPlan => {
  const steps = sourceSteps(stack)
  const first = steps[0]
  const entry = first === undefined ? undefined : lookup(first.tool)
  const counts = Math.max(1, stack.items.length)
  const input = {
    type: "files" as const,
    tokens: entry?.accepts ?? [],
    count: counts,
  }
  const planned = plan(steps, lookup, input)
  const tailStart = planned.steps.findIndex((step) => step.mode === "all")
  const prefix = tailStart === -1 ? planned.steps : planned.steps.slice(0, tailStart)
  const tail = tailStart === -1 ? [] : planned.steps.slice(tailStart)
  const values = new Map(steps.map((step) => [step.id, step.values] as const)) as ReadonlyMap<
    string,
    Readonly<Record<string, unknown>>
  >
  return {
    plan: planned,
    steps,
    prefix,
    tail,
    tailStart: tailStart === -1 ? -1 : tailStart,
    values,
    issue: steps.length === 0 ? "This stack has no steps." : (planned.issues[0]?.message ?? null),
  }
}

export const isTerminal = (status: StackItemStatus): boolean =>
  status === "done" ||
  status === "failed" ||
  status === "interrupted" ||
  status === "skipped" ||
  status === "cancelled"

export const isRetryable = (status: StackItemStatus): boolean =>
  status === "failed" || status === "interrupted" || status === "skipped"

/** Return a stack with one item patched; leaves `error` absent when null. */
export const withItem = (
  stack: StackRecord,
  itemId: string,
  patch: (item: StackItem) => StackItem,
): StackRecord => ({
  ...stack,
  items: stack.items.map((item) => (item.id === itemId ? patch(item) : item)),
})

export const withoutError = (item: StackItem): StackItem => {
  if (item.error === undefined) return item
  // oxlint-disable-next-line no-unused-vars -- omit the optional field
  const { error: _error, ...rest } = item
  return rest
}

export const withError = (item: StackItem, error: string): StackItem => ({
  ...withoutError(item),
  error,
})

export const withCombined = (stack: StackRecord, combined: StackItem | undefined): StackRecord => {
  if (combined === undefined) {
    if (stack.combined === undefined) return stack
    // oxlint-disable-next-line no-unused-vars -- omit the optional field
    const { combined: _combined, ...rest } = stack
    return rest
  }
  return { ...stack, combined }
}

export const withoutSettledAt = (stack: StackRecord): StackRecord => {
  if (stack.settledAt === undefined) return stack
  // oxlint-disable-next-line no-unused-vars -- omit the optional field
  const { settledAt: _settledAt, ...rest } = stack
  return rest
}

export const withSettledAt = (stack: StackRecord, settledAt: number): StackRecord => ({
  ...stack,
  settledAt,
})
