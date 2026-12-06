import { Cause, Clock, Context, Effect, Result, Schema, Stream } from "effect"
import { createEffectEventStreamLogic, createEffectLogic, setupEffect } from "@xstate/effect"
import { extensionForFormat, fileItem, runFlow, type FlowEvent, type Item } from "@liteutils/flow"
import type { TextFormat } from "@liteutils/toolkit"
import {
  RunUnit,
  StackItem,
  StackOutput,
  StackRecord,
  isRetryable,
  isTerminal,
  planStack,
  withCombined,
  withError,
  withItem,
  withSettledAt,
  withoutError,
  withoutSettledAt,
  type StackFlowPlan,
  type StackItemStatus,
  type StackLookup,
} from "./stackTypes.ts"

export const STACK_LANE_COUNT = 4
/** One worker slot is reserved for the tool page, so three stacks may run. */
export const STACK_MAX_CONCURRENCY = 3
export const STACK_RETENTION_MS = 7 * 24 * 60 * 60 * 1000

/**
 * Persistence and file I/O behind the queue. `apps/web/src/stacks/stackStore`
 * implements it; machine tests use an in-memory fake so scheduling is tested
 * without a browser.
 */
export interface StackOutputFile {
  readonly path: string
  readonly file: File
}

export interface StackStoreApi {
  readonly load: Effect.Effect<ReadonlyArray<StackRecord>>
  readonly save: (record: StackRecord) => Effect.Effect<void>
  readonly remove: (stackId: string) => Effect.Effect<void>
  readonly readInput: (stackId: string, itemId: string, path: string) => Effect.Effect<File | null>
  readonly writeOutputs: (
    stackId: string,
    itemId: string,
    files: ReadonlyArray<StackOutputFile>,
  ) => Effect.Effect<ReadonlyArray<StackOutput>>
  readonly pruneInputs: (
    stack: StackRecord,
    keepItemIds: ReadonlyArray<string>,
  ) => Effect.Effect<void>
  readonly cleanup: (now: number, retentionMs: number) => Effect.Effect<ReadonlyArray<string>>
}

export class StackStore extends Context.Service<StackStore, StackStoreApi>()(
  "@liteutils/stacks/StackStore",
) {}

export const StackQueueInput = Schema.Struct({
  concurrency: Schema.Finite,
  memoryLimitBytes: Schema.Finite,
  retentionMs: Schema.Finite,
  /**
   * A function cannot be schema-validated. The machine receives the generated
   * catalog lookup from its host; tests pass a tiny map lookup.
   */
  lookup: Schema.Unknown,
})
export type StackQueueInput = typeof StackQueueInput.Type

export const StackQueueContext = Schema.Struct({
  stacks: Schema.Array(StackRecord),
  lanes: Schema.Array(Schema.NullOr(RunUnit)),
  blocked: Schema.Array(Schema.String),
  lookup: Schema.Unknown,
  concurrency: Schema.Finite,
  memoryLimitBytes: Schema.Finite,
  retentionMs: Schema.Finite,
  now: Schema.Finite,
  error: Schema.NullOr(Schema.String),
})
export type StackQueueContext = typeof StackQueueContext.Type

const UnitProgressEvent = Schema.Struct({
  type: Schema.Literal("UNIT_PROGRESS"),
  stackId: Schema.String,
  itemId: Schema.String,
  pct: Schema.Finite,
  step: Schema.Finite,
})

const UnitSettledEvent = Schema.Struct({
  type: Schema.Literal("UNIT_SETTLED"),
  stackId: Schema.String,
  itemId: Schema.String,
  mode: Schema.Literals(["item", "combined"]),
  outputs: Schema.Array(StackOutput),
  error: Schema.NullOr(Schema.String),
  step: Schema.Finite,
  at: Schema.Finite,
})

const StackEvent = Schema.Union([
  Schema.Struct({ type: Schema.Literal("CREATE"), stack: StackRecord }),
  Schema.Struct({ type: Schema.Literal("PAUSE"), stackId: Schema.String }),
  Schema.Struct({ type: Schema.Literal("RESUME"), stackId: Schema.String }),
  Schema.Struct({ type: Schema.Literal("CANCEL"), stackId: Schema.String }),
  Schema.Struct({ type: Schema.Literal("REMOVE"), stackId: Schema.String }),
  Schema.Struct({
    type: Schema.Literal("RETRY_ITEM"),
    stackId: Schema.String,
    itemId: Schema.String,
  }),
  Schema.Struct({ type: Schema.Literal("RETRY_FAILED"), stackId: Schema.String }),
  Schema.Struct({
    type: Schema.Literal("CONTINUE_WITHOUT_FAILED"),
    stackId: Schema.String,
  }),
  Schema.Struct({ type: Schema.Literal("CLEANUP") }),
  Schema.Struct({ type: Schema.Literal("CLEANED"), removed: Schema.Array(Schema.String) }),
  Schema.Struct({ type: Schema.Literal("LANE_START"), lane: Schema.Finite, unit: RunUnit }),
  Schema.Struct({ type: Schema.Literal("LANE_CANCEL"), stackId: Schema.String }),
  UnitProgressEvent,
  UnitSettledEvent,
])
export type StackEvent = typeof StackEvent.Type

const lookupOf = (context: StackQueueContext): StackLookup => {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- host boundary
  return context.lookup as StackLookup
}

interface QueueSelfHandle {
  readonly send: (event: Record<string, unknown>) => void
  readonly getSnapshot: () => unknown
}

const queueSelfOf = (self: unknown): QueueSelfHandle => {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- XState actor argument
  return self as QueueSelfHandle
}

const contextOf = (self: unknown): StackQueueContext => {
  const snapshot = queueSelfOf(self).getSnapshot()
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- machine snapshot
  return (snapshot as { context: StackQueueContext }).context
}

const replaceLane = (
  lanes: ReadonlyArray<RunUnit | null>,
  index: number,
  unit: RunUnit | null,
): ReadonlyArray<RunUnit | null> => lanes.map((lane, at) => (at === index ? unit : lane))

const markDone = (stack: StackRecord, now: number): StackRecord =>
  stack.status === "cancelled"
    ? stack
    : withSettledAt({ ...stack, status: "done" }, stack.settledAt ?? now)

const failEveryItem = (stack: StackRecord, message: string, now: number): StackRecord => {
  const items = stack.items.map((item) => {
    if (item.status === "cancelled") return item
    return withError(
      {
        ...item,
        status: "failed" as const,
        step: 0,
        pct: 0,
        outputs: [],
      },
      message,
    )
  })
  const combined =
    stack.combined === undefined
      ? undefined
      : withError(
          {
            ...stack.combined,
            status: "failed" as const,
            pct: 0,
            outputs: [],
          },
          message,
        )
  return withCombined(
    {
      ...stack,
      status: "done",
      settledAt: stack.settledAt ?? now,
      items,
    },
    combined,
  )
}

interface Evaluation {
  readonly stack: StackRecord
  readonly blocked: boolean
}

/**
 * Pure stack settlement: decide whether the stack is done, whether a blocked
 * fan-in needs the visitor's choice, or whether the scheduler may run the
 * `all` tail. It never starts work.
 */
export const evaluateStack = (
  stack: StackRecord,
  lookup: StackLookup,
  now: number,
  alreadyBlocked: boolean,
): Evaluation => {
  if (stack.status === "cancelled" || stack.status === "done") {
    return { stack, blocked: false }
  }
  const plan = planStack(stack, lookup)
  if (plan.issue !== null) {
    return { stack: failEveryItem(stack, plan.issue, now), blocked: false }
  }

  if (stack.combined !== undefined) {
    if (isTerminal(stack.combined.status)) {
      return { stack: markDone(stack, now), blocked: false }
    }
    if (stack.combined.status === "running" || stack.combined.status === "queued") {
      return { stack, blocked: false }
    }
  }

  const itemsSettled = stack.items.every((item) => isTerminal(item.status))
  if (plan.tail.length === 0) {
    return {
      stack: itemsSettled ? markDone(stack, now) : stack,
      blocked: false,
    }
  }

  if (plan.prefix.length === 0) {
    // The first step already fans in: the scheduler runs one combined unit as
    // soon as the stack is created, without per-input work.
    return { stack, blocked: false }
  }

  if (!itemsSettled) return { stack, blocked: false }

  const failures = stack.items.filter(
    (item) => item.status === "failed" || item.status === "interrupted",
  )
  if (failures.length > 0) {
    if (alreadyBlocked) return { stack, blocked: true }
    if (stack.fanIn === "stop") return { stack, blocked: true }
    return {
      stack: {
        ...stack,
        items: stack.items.map((item) =>
          failures.includes(item) ? { ...item, status: "skipped" as const } : item,
        ),
      },
      blocked: false,
    }
  }

  const survivors = stack.items.filter((item) => item.status === "done")
  if (survivors.length === 0) {
    const combined: StackItem = {
      id: "combined",
      path: "Combined output",
      size: 0,
      status: "failed",
      step: Math.max(0, plan.tailStart),
      pct: 0,
      error: "Every input failed, so the combined step could not run.",
      outputs: [],
    }
    return {
      stack: withCombined(
        { ...stack, status: "done", settledAt: stack.settledAt ?? now },
        combined,
      ),
      blocked: false,
    }
  }
  return { stack, blocked: false }
}

const applyPlanToLoaded = (stack: StackRecord, lookup: StackLookup, now: number): Evaluation => {
  let next = stack
  const interruptedItems = next.items.some((item) => item.status === "running")
  const interruptedCombined = next.combined?.status === "running"
  if (interruptedItems || interruptedCombined) {
    next = {
      ...next,
      ...(next.status === "running" ? { status: "paused" as const } : {}),
      items: next.items.map((item) =>
        item.status === "running"
          ? { ...item, status: "interrupted" as const, pct: 0, outputs: [] }
          : item,
      ),
      ...(next.combined === undefined
        ? {}
        : {
            combined:
              next.combined.status === "running"
                ? {
                    ...next.combined,
                    status: "interrupted" as const,
                    pct: 0,
                    outputs: [],
                  }
                : next.combined,
          }),
    }
  }
  return evaluateStack(next, lookup, now, false)
}

const loadQueue = createEffectLogic({
  schemas: {
    input: Schema.Struct({
      retentionMs: Schema.Finite,
      lookup: Schema.Unknown,
    }),
    output: Schema.Struct({
      stacks: Schema.Array(StackRecord),
      blocked: Schema.Array(Schema.String),
      now: Schema.Finite,
    }),
  },
  effect: ({ input }) =>
    Effect.gen(function* () {
      const store = yield* StackStore
      const now = yield* Clock.currentTimeMillis
      const removed = yield* store.cleanup(now, input.retentionMs)
      const records = yield* store.load
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- host boundary
      const lookup = input.lookup as StackLookup
      const removedSet = new Set(removed)
      const stacks: Array<StackRecord> = []
      const blocked: Array<string> = []
      for (const record of records) {
        if (removedSet.has(record.id)) continue
        const evaluation = applyPlanToLoaded(record, lookup, now)
        stacks.push(evaluation.stack)
        if (evaluation.blocked) blocked.push(evaluation.stack.id)
      }
      yield* Effect.forEach(stacks, (stack) => store.save(stack), { concurrency: 1 })
      return { stacks, blocked, now }
    }),
})

const MIME_FOR_FORMAT: Readonly<Record<TextFormat, string>> = {
  text: "text/plain",
  json: "application/json",
  csv: "text/csv",
  tsv: "text/tab-separated-values",
  markdown: "text/markdown",
  html: "text/html",
  xml: "application/xml",
  yaml: "application/yaml",
  css: "text/css",
  js: "text/javascript",
  sql: "text/plain",
  svg: "image/svg+xml",
}

const uniquePath = (path: string, used: Set<string>): string => {
  const clean = path.replaceAll("\\", "/").replace(/^\/+/, "")
  if (!used.has(clean)) {
    used.add(clean)
    return clean
  }
  const slash = clean.lastIndexOf("/")
  const folder = slash === -1 ? "" : clean.slice(0, slash + 1)
  const name = slash === -1 ? clean : clean.slice(slash + 1)
  const dot = name.lastIndexOf(".")
  const stem = dot <= 0 ? name : name.slice(0, dot)
  const extension = dot <= 0 ? "" : name.slice(dot)
  let index = 2
  while (used.has(`${folder}${stem} (${index})${extension}`)) index += 1
  const next = `${folder}${stem} (${index})${extension}`
  used.add(next)
  return next
}

const outputFiles = (items: ReadonlyArray<Item>): ReadonlyArray<StackOutputFile> => {
  // A result can carry both file blocks and a primary text (a job summary,
  // for example). The files are the user's outputs; the text stays available
  // to a later step but should not become a sibling `.txt` in the delivery.
  const filesOnly = items.filter((item) => item.type === "file")
  const chosen = filesOnly.length > 0 ? filesOnly : items
  const used = new Set<string>()
  const files: Array<StackOutputFile> = []
  for (const item of chosen) {
    if (item.type === "file") {
      files.push({ path: uniquePath(item.path, used), file: item.file })
      continue
    }
    const extension = extensionForFormat(item.format)
    const hasExtension = /\.[a-z0-9]+$/i.test(item.path)
    const path = hasExtension ? item.path : `${item.path}.${extension}`
    const clean = uniquePath(path, used)
    const name = clean.split("/").at(-1) ?? clean
    files.push({
      path: clean,
      file: new File([item.text], name, { type: MIME_FOR_FORMAT[item.format] }),
    })
  }
  return files
}

const runUnit = createEffectEventStreamLogic({
  schemas: {
    input: Schema.Struct({
      stack: StackRecord,
      unit: RunUnit,
      lookup: Schema.Unknown,
    }),
  },
  stream: ({ input }) =>
    Stream.unwrap(
      Effect.gen(function* () {
        const store = yield* StackStore
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- host boundary
        const lookup = input.lookup as StackLookup
        const plan = planStack(input.stack, lookup)
        const itemId = input.unit.itemId
        const stepIndex = new Map(plan.steps.map((step, index) => [step.id, index] as const))
        let at = yield* Clock.currentTimeMillis
        const settled = (
          outputs: ReadonlyArray<StackOutput>,
          error: string | null,
          step: number,
        ): {
          readonly type: "UNIT_SETTLED"
          readonly stackId: string
          readonly itemId: string
          readonly mode: "item" | "combined"
          readonly outputs: ReadonlyArray<StackOutput>
          readonly error: string | null
          readonly step: number
          readonly at: number
        } => ({
          type: "UNIT_SETTLED",
          stackId: input.stack.id,
          itemId,
          mode: input.unit.mode,
          outputs: [...outputs],
          error,
          step,
          at,
        })

        if (plan.issue !== null) {
          return Stream.make(settled([], plan.issue, Math.max(0, plan.tailStart)))
        }

        const missing: Array<string> = []
        const inputs = yield* Effect.forEach(
          input.unit.survivorIds,
          (sourceId) =>
            Effect.gen(function* () {
              const source = input.stack.items.find((candidate) => candidate.id === sourceId)
              const file = yield* store.readInput(
                input.stack.id,
                sourceId,
                source?.path ?? sourceId,
              )
              if (file === null) {
                missing.push(sourceId)
                return null
              }
              return fileItem({
                file,
                source: sourceId,
                path: source?.path ?? file.name,
              })
            }),
          { concurrency: 2 },
        )
        const present = inputs.filter((candidate): candidate is Item => candidate !== null)
        if (missing.length > 0 || present.length === 0) {
          const message =
            missing.length > 0
              ? "The input file is no longer available. Start the stack again."
              : "The stack input is missing."
          return Stream.make(settled([], message, Math.max(0, plan.tailStart)))
        }

        const steps = input.unit.mode === "item" ? plan.prefix : plan.tail
        if (steps.length === 0) {
          return Stream.make(settled([], "There is no step to run for this item.", 0))
        }
        let failure: string | null = null
        let failureStep = 0
        let lastStep = 0
        let finalItems: ReadonlyArray<Item> = []
        let sawDone = false
        let lastPctAt = -1
        let lastPct = -1

        const progressEvents = runFlow({ ...plan.plan, steps }, plan.values, present, {
          fanIn: input.stack.fanIn,
        }).pipe(
          Stream.tap((event: FlowEvent) =>
            Effect.sync(() => {
              switch (event.type) {
                case "StepStarted":
                case "StepProgress":
                case "StepDone": {
                  lastStep = stepIndex.get(event.stepId) ?? lastStep
                  return
                }
                case "StepFailed": {
                  failure = event.message
                  failureStep = stepIndex.get(event.stepId) ?? failureStep
                  return
                }
                case "FlowDone": {
                  sawDone = true
                  finalItems = event.items
                  return
                }
              }
            }),
          ),
          Stream.filterMap((event: FlowEvent) => {
            if (event.type !== "StepProgress") return Result.fail<FlowEvent>(event)
            lastStep = stepIndex.get(event.stepId) ?? lastStep
            const stepCount = Math.max(1, steps.length)
            const pct = Math.max(0, Math.min(100, ((lastStep + event.pct / 100) / stepCount) * 100))
            const now = performanceNow()
            if (pct < 100 && now - lastPctAt < 250) return Result.fail<FlowEvent>(event)
            if (pct === lastPct) return Result.fail<FlowEvent>(event)
            lastPctAt = now
            lastPct = pct
            return Result.succeed({
              type: "UNIT_PROGRESS" as const,
              stackId: input.stack.id,
              itemId,
              pct,
              step: lastStep,
            })
          }),
        )

        const finalEvent = Stream.fromEffect(
          Effect.gen(function* () {
            const step = Math.max(failureStep, lastStep)
            if (failure !== null) return settled([], failure, step)
            if (!sawDone) return settled([], "The step ended without a result.", step)
            const files = outputFiles(finalItems)
            const outputs =
              files.length === 0 ? [] : yield* store.writeOutputs(input.stack.id, itemId, files)
            at = yield* Clock.currentTimeMillis
            return settled(outputs, null, step)
          }),
        )

        return progressEvents.pipe(Stream.concat(finalEvent))
      }),
    ).pipe(
      Stream.catchCause((cause) =>
        Cause.hasInterrupts(cause)
          ? Stream.empty
          : Stream.make({
              type: "UNIT_SETTLED" as const,
              stackId: input.stack.id,
              itemId: input.unit.itemId,
              mode: input.unit.mode,
              outputs: [],
              error: "The stack item stopped unexpectedly.",
              step: 0,
              at: input.stack.createdAt,
            }),
      ),
    ),
})

const performanceNow = (): number =>
  typeof performance === "undefined" ? Date.now() : performance.now()

interface Start {
  readonly lane: number
  readonly unit: RunUnit
}

const itemUnit = (stack: StackRecord, item: StackItem): RunUnit => ({
  stackId: stack.id,
  itemId: item.id,
  mode: "item",
  bytes: item.size,
  survivorIds: [item.id],
})

const combinedUnit = (stack: StackRecord, plan: StackFlowPlan): RunUnit | undefined => {
  const survivors =
    plan.prefix.length === 0
      ? stack.items.filter((candidate) => candidate.status !== "cancelled")
      : stack.items.filter((candidate) => candidate.status === "done")
  if (survivors.length === 0) return undefined
  return {
    stackId: stack.id,
    itemId: "combined",
    mode: "combined",
    bytes: survivors.reduce((total, candidate) => total + candidate.size, 0),
    survivorIds: survivors.map((candidate) => candidate.id),
  }
}

/**
 * Pick the next runs, FIFO across stacks. The memory guard charges the bytes
 * of inputs in flight; a single item larger than the limit runs alone.
 */
export const selectStarts = (context: StackQueueContext): ReadonlyArray<Start> => {
  const free = context.lanes
    .map((unit, index) => (unit === null && index < context.concurrency ? index : -1))
    .filter((index) => index >= 0)
  if (free.length === 0) return []

  let activeBytes = context.lanes.reduce((total, unit) => total + (unit?.bytes ?? 0), 0)
  const starts: Array<Start> = []
  const ordered = [...context.stacks].toSorted(
    (left, right) => left.createdAt - right.createdAt || left.id.localeCompare(right.id),
  )
  const lookup = lookupOf(context)

  outer: for (const stack of ordered) {
    if (free.length === 0) break
    if (stack.status !== "running" || context.blocked.includes(stack.id)) continue
    const plan = planStack(stack, lookup)
    if (plan.issue !== null) continue

    const units: Array<RunUnit> = []
    if (plan.prefix.length > 0) {
      for (const item of stack.items) {
        if (item.status === "queued") units.push(itemUnit(stack, item))
      }
    }
    if (
      plan.tail.length > 0 &&
      stack.combined === undefined &&
      (plan.prefix.length === 0 || stack.items.every((item) => isTerminal(item.status)))
    ) {
      const failures = stack.items.some(
        (item) => item.status === "failed" || item.status === "interrupted",
      )
      if (!failures) {
        const combined = combinedUnit(stack, plan)
        if (combined !== undefined) units.push(combined)
      }
    }

    for (const unit of units) {
      if (free.length === 0) break
      if (activeBytes > 0 && activeBytes + unit.bytes > context.memoryLimitBytes) continue
      const lane = free.shift()
      if (lane === undefined) break
      starts.push({ lane, unit })
      activeBytes += unit.bytes
      if (unit.bytes > context.memoryLimitBytes) break outer
    }
  }
  return starts
}

const settledPatch = (
  context: StackQueueContext,
  event: typeof UnitSettledEvent.Type,
): Pick<StackQueueContext, "stacks" | "blocked" | "now"> => {
  const lookup = lookupOf(context)
  const now = Math.max(context.now, event.at)
  let stackBlocked = false
  const stacks = context.stacks.map((stack) => {
    if (stack.id !== event.stackId) return stack
    let next =
      event.mode === "combined"
        ? withCombined(
            stack,
            withStatus(
              stack.combined ?? {
                id: "combined",
                path: "Combined output",
                size: 0,
                status: "queued",
                step: 0,
                pct: 0,
                outputs: [],
              },
              event.error === null ? "done" : "failed",
              event.error,
              event.outputs,
              event.step,
            ),
          )
        : withItem(stack, event.itemId, (item) =>
            withStatus(
              item,
              event.error === null ? "done" : "failed",
              event.error,
              event.outputs,
              event.step,
            ),
          )
    if (next !== stack && event.mode === "combined") {
      next = {
        ...next,
        items: next.items.map((item) =>
          item.status === "queued"
            ? event.error === null
              ? { ...item, status: "done" as const, step: event.step, pct: 100 }
              : withError(
                  {
                    ...item,
                    status: "failed" as const,
                    step: event.step,
                    pct: 0,
                    outputs: [],
                  },
                  event.error ?? "The combined step failed.",
                )
            : item,
        ),
      }
    }
    const evaluation = evaluateStack(next, lookup, now, context.blocked.includes(stack.id))
    stackBlocked = evaluation.blocked
    return evaluation.stack
  })
  const blocked = context.blocked.filter((id) => id !== event.stackId)
  if (stackBlocked) blocked.push(event.stackId)
  return { stacks, blocked, now }
}

const withStatus = (
  item: StackItem,
  status: StackItemStatus,
  error: string | null,
  outputs: ReadonlyArray<StackOutput>,
  step: number,
): StackItem => {
  const base: StackItem = {
    ...withoutError(item),
    status,
    step,
    pct: status === "done" ? 100 : item.pct,
    outputs: [...outputs],
  }
  return error === null ? base : withError(base, error)
}

/**
 * Mark the unit's row running as soon as its lane starts, so the UI and a
 * reload both see the work as in flight. A combined unit's rows are the stack
 * row plus its combined row.
 */
const markUnitRunning = (stacks: ReadonlyArray<StackRecord>, unit: RunUnit): StackRecord[] =>
  stacks.map((stack) => {
    if (stack.id !== unit.stackId) return stack
    if (unit.mode === "item") {
      return withItem(stack, unit.itemId, (item) =>
        item.status === "queued" ? { ...item, status: "running" as const, pct: 0, step: 0 } : item,
      )
    }
    return withCombined(
      { ...stack, status: "running" as const },
      {
        ...(stack.combined ?? {
          id: "combined",
          path: "Combined output",
          size: 0,
          step: 0,
          pct: 0,
          outputs: [],
        }),
        status: "running" as const,
        pct: 0,
        step: 0,
        outputs: [],
      },
    )
  })

const pausePatch = (stacks: ReadonlyArray<StackRecord>, stackId: string): StackRecord[] =>
  stacks.map((stack) =>
    stack.id === stackId && stack.status === "running"
      ? { ...stack, status: "paused" as const }
      : stack,
  )

const resumePatch = (stacks: ReadonlyArray<StackRecord>, stackId: string): StackRecord[] =>
  stacks.map((stack) =>
    stack.id === stackId && stack.status === "paused"
      ? { ...stack, status: "running" as const }
      : stack,
  )

const cancelPatch = (
  stacks: ReadonlyArray<StackRecord>,
  stackId: string,
  now: number,
): StackRecord[] =>
  stacks.map((stack) => {
    if (stack.id !== stackId || stack.status === "done" || stack.status === "cancelled") {
      return stack
    }
    const items = stack.items.map((item) =>
      item.status === "queued" || item.status === "running"
        ? { ...item, status: "cancelled" as const, pct: 0, outputs: [] }
        : item,
    )
    const combined =
      stack.combined === undefined ||
      (stack.combined.status !== "queued" && stack.combined.status !== "running")
        ? stack.combined
        : { ...stack.combined, status: "cancelled" as const, pct: 0, outputs: [] }
    return withSettledAt(
      withCombined(
        {
          ...stack,
          status: "cancelled",
          items,
        },
        combined,
      ),
      now,
    )
  })

const retryItemPatch = (
  stacks: ReadonlyArray<StackRecord>,
  stackId: string,
  itemId: string,
): StackRecord[] =>
  stacks.map((stack) => {
    if (stack.id !== stackId) return stack
    if (itemId === "combined") {
      if (stack.combined === undefined || stack.combined.status === "running") return stack
      return withoutSettledAt(
        withCombined(
          {
            ...stack,
            status: "running",
          },
          undefined,
        ),
      )
    }
    const target = stack.items.find((item) => item.id === itemId)
    if (target === undefined || !isRetryable(target.status)) return stack
    return withoutSettledAt(
      withCombined(
        {
          ...stack,
          status: "running",
          items: stack.items.map((item) =>
            item.id === itemId
              ? {
                  ...withoutError(item),
                  status: "queued" as const,
                  pct: 0,
                  step: 0,
                  outputs: [],
                }
              : item,
          ),
        },
        undefined,
      ),
    )
  })

const retryFailedPatch = (stacks: ReadonlyArray<StackRecord>, stackId: string): StackRecord[] =>
  stacks.map((stack) => {
    if (stack.id !== stackId) return stack
    const items = stack.items.map((item) =>
      item.status === "failed" || item.status === "interrupted"
        ? {
            ...withoutError(item),
            status: "queued" as const,
            pct: 0,
            step: 0,
            outputs: [],
          }
        : item,
    )
    const resetCombined =
      stack.combined !== undefined &&
      (stack.combined.status === "failed" || stack.combined.status === "interrupted")
    if (!items.some((item, index) => item !== stack.items[index]) && !resetCombined) {
      return stack
    }
    return withoutSettledAt(
      withCombined(
        { ...stack, status: "running", items },
        resetCombined ? undefined : stack.combined,
      ),
    )
  })

const continueWithoutFailedPatch = (
  stacks: ReadonlyArray<StackRecord>,
  stackId: string,
): StackRecord[] =>
  stacks.map((stack) => {
    if (stack.id !== stackId) return stack
    const failures = stack.items.some(
      (item) => item.status === "failed" || item.status === "interrupted",
    )
    const failedCombined =
      stack.combined !== undefined &&
      (stack.combined.status === "failed" || stack.combined.status === "interrupted")
    if (!failures && !failedCombined) return stack
    return withoutSettledAt(
      withCombined(
        {
          ...stack,
          status: "running",
          items: stack.items.map((item) =>
            item.status === "failed" || item.status === "interrupted"
              ? { ...item, status: "skipped" as const }
              : item,
          ),
        },
        failedCombined ? undefined : stack.combined,
      ),
    )
  })

const saveStacks = ({ self }: { readonly self: unknown }) =>
  Effect.gen(function* () {
    const store = yield* StackStore
    const context = contextOf(self)
    yield* Effect.forEach(context.stacks, (stack) => store.save(stack), {
      concurrency: 1,
    }).pipe(Effect.asVoid)
  })

const pruneInputs = ({ self }: { readonly self: unknown }) =>
  Effect.gen(function* () {
    const store = yield* StackStore
    const context = contextOf(self)
    for (const stack of context.stacks) {
      if (stack.status === "cancelled") {
        yield* store.pruneInputs(stack, [])
        continue
      }
      if (stack.status !== "done") continue
      const keep = stack.items.flatMap((item) =>
        item.status === "failed" || item.status === "interrupted" ? [item.id] : [],
      )
      yield* store.pruneInputs(stack, keep)
    }
  })

const eventStackId = (event: { readonly type: string }): string | null => {
  if (!("stackId" in event)) return null
  const stackId = event.stackId
  return typeof stackId === "string" ? stackId : null
}

const abortStack = ({
  self,
  event,
}: {
  readonly self: unknown
  readonly event: { readonly type: string }
}) =>
  Effect.sync(() => {
    if (event.type !== "CANCEL" && event.type !== "REMOVE") return
    const stackId = eventStackId(event)
    if (stackId === null) return
    const context = contextOf(self)
    const actor = queueSelfOf(self)
    context.lanes.forEach((unit, lane) => {
      if (unit !== null && unit.stackId === stackId) {
        actor.send({ type: "LANE_CANCEL", stackId, lane })
      }
    })
  })

const removeStored = ({ event }: { readonly event: { readonly type: string } }) =>
  event.type === "REMOVE"
    ? Effect.gen(function* () {
        const store = yield* StackStore
        const stackId = eventStackId(event)
        if (stackId !== null) yield* store.remove(stackId)
      })
    : Effect.void

const cleanupExpired = ({ self }: { readonly self: unknown }) =>
  Effect.gen(function* () {
    const store = yield* StackStore
    const context = contextOf(self)
    const now = yield* Clock.currentTimeMillis
    const removed = yield* store.cleanup(now, context.retentionMs)
    if (removed.length > 0) queueSelfOf(self).send({ type: "CLEANED", removed })
  })

const pump = ({ self }: { readonly self: unknown }) =>
  Effect.sync(() => {
    const actor = queueSelfOf(self)
    const context = contextOf(self)
    for (const start of selectStarts(context)) {
      actor.send({ type: "LANE_START", lane: start.lane, unit: start.unit })
    }
  })

interface LaneActions {
  readonly pump: (...args: never[]) => void
}

interface LaneEntryArgs {
  readonly self: unknown
  readonly actions: LaneActions
}

interface LaneStartArgs {
  readonly context: StackQueueContext
  readonly event: Extract<StackEvent, { type: "LANE_START" }>
}

interface LaneCancelArgs {
  readonly context: StackQueueContext
  readonly event: Extract<StackEvent, { type: "LANE_CANCEL" }>
}

interface LaneInvokeArgs {
  readonly context: StackQueueContext
}

interface LaneDoneArgs {
  readonly context: StackQueueContext
}

type LaneEnqueue = (action: (...args: never[]) => void, params?: unknown) => void

// oxlint-disable-next-line typescript/no-explicit-any -- dynamic parallel lane config
const laneStates = (index: number): any => ({
  initial: "idle",
  states: {
    idle: {
      entry: (args: LaneEntryArgs, enq: LaneEnqueue) => {
        enq(args.actions.pump, args)
      },
      on: {
        LANE_START: ({ context, event }: LaneStartArgs) =>
          event.lane === index
            ? {
                target: "working" as const,
                context: {
                  lanes: replaceLane(context.lanes, index, event.unit),
                  stacks: markUnitRunning(context.stacks, event.unit),
                },
              }
            : undefined,
      },
    },
    working: {
      invoke: {
        src: "runUnit" as const,
        input: ({ context }: LaneInvokeArgs) => {
          const unit = context.lanes[index]
          const stack = context.stacks.find((candidate) => candidate.id === unit?.stackId)
          if (unit === null || unit === undefined || stack === undefined) {
            throw new Error("A stack lane started without a runnable unit.")
          }
          return { stack, unit, lookup: context.lookup }
        },
        onDone: {
          target: "idle" as const,
          context: ({ context }: LaneDoneArgs) => ({
            lanes: replaceLane(context.lanes, index, null),
          }),
        },
        onError: {
          target: "idle" as const,
          context: ({ context }: LaneDoneArgs) => ({
            lanes: replaceLane(context.lanes, index, null),
          }),
        },
      },
      on: {
        LANE_CANCEL: ({ context, event }: LaneCancelArgs) => {
          const unit = context.lanes[index]
          if (unit === null || unit === undefined || unit.stackId !== event.stackId) {
            return undefined
          }
          return {
            target: "idle" as const,
            context: { lanes: replaceLane(context.lanes, index, null) },
          }
        },
      },
    },
  },
})

export const stackQueueMachine = setupEffect({
  schemas: {
    input: StackQueueInput,
    context: StackQueueContext,
    events: {
      CREATE: Schema.Struct({ stack: StackRecord }),
      PAUSE: Schema.Struct({ stackId: Schema.String }),
      RESUME: Schema.Struct({ stackId: Schema.String }),
      CANCEL: Schema.Struct({ stackId: Schema.String }),
      REMOVE: Schema.Struct({ stackId: Schema.String }),
      RETRY_ITEM: Schema.Struct({ stackId: Schema.String, itemId: Schema.String }),
      RETRY_FAILED: Schema.Struct({ stackId: Schema.String }),
      CONTINUE_WITHOUT_FAILED: Schema.Struct({ stackId: Schema.String }),
      CLEANUP: Schema.Struct({}),
      CLEANED: Schema.Struct({ removed: Schema.Array(Schema.String) }),
      LANE_START: Schema.Struct({ lane: Schema.Finite, unit: RunUnit }),
      LANE_CANCEL: Schema.Struct({ stackId: Schema.String }),
      UNIT_PROGRESS: Schema.Struct({
        stackId: Schema.String,
        itemId: Schema.String,
        pct: Schema.Finite,
        step: Schema.Finite,
      }),
      UNIT_SETTLED: Schema.Struct({
        stackId: Schema.String,
        itemId: Schema.String,
        mode: Schema.Literals(["item", "combined"]),
        outputs: Schema.Array(StackOutput),
        error: Schema.NullOr(Schema.String),
        step: Schema.Finite,
        at: Schema.Finite,
      }),
    },
  },
  actions: {
    pump,
    saveStacks,
    pruneInputs,
    abortStack,
    removeStored,
    cleanupExpired,
  },
  actors: { loadQueue, runUnit },
  guards: {},
}).createMachine({
  id: "stackQueue",
  initial: "loading",
  context: ({ input }) => ({
    stacks: [],
    lanes: Array.from({ length: STACK_LANE_COUNT }, () => null),
    blocked: [],
    lookup: input.lookup,
    concurrency: Math.max(1, Math.min(STACK_MAX_CONCURRENCY, Math.floor(input.concurrency))),
    memoryLimitBytes: Math.max(1, input.memoryLimitBytes),
    retentionMs: Math.max(1, input.retentionMs),
    now: 0,
    error: null,
  }),
  states: {
    loading: {
      invoke: {
        src: "loadQueue",
        input: ({ context }) => ({
          retentionMs: context.retentionMs,
          lookup: context.lookup,
        }),
        onDone: ({ event }) => ({
          target: "ready",
          context: {
            stacks: event.output.stacks,
            blocked: event.output.blocked,
            now: event.output.now,
            error: null,
          },
        }),
        onError: ({ event }) => ({
          target: "ready",
          context: { error: Cause.pretty(event.error.cause) },
        }),
      },
    },
    ready: {
      type: "parallel",
      entry: (args, enq) => {
        enq(args.actions.pump, args)
      },
      states: {
        lane0: laneStates(0),
        lane1: laneStates(1),
        lane2: laneStates(2),
        lane3: laneStates(3),
      },
      on: {
        CREATE: (args, enq) => {
          const { context, event, actions } = args
          enq(actions.saveStacks, args)
          enq(actions.pump, args)
          const lookup = lookupOf(context)
          const rest = context.stacks.filter((stack) => stack.id !== event.stack.id)
          const evaluation = evaluateStack(event.stack, lookup, context.now, false)
          const blocked = context.blocked.filter((id) => id !== event.stack.id)
          if (evaluation.blocked) blocked.push(event.stack.id)
          return {
            context: {
              stacks: [...rest, evaluation.stack],
              blocked,
            },
          }
        },
        PAUSE: (args, enq) => {
          const { context, event, actions } = args
          enq(actions.saveStacks, args)
          enq(actions.pump, args)
          return { context: { stacks: pausePatch(context.stacks, event.stackId) } }
        },
        RESUME: (args, enq) => {
          const { context, event, actions } = args
          enq(actions.saveStacks, args)
          enq(actions.pump, args)
          return { context: { stacks: resumePatch(context.stacks, event.stackId) } }
        },
        CANCEL: (args, enq) => {
          const { context, event, actions } = args
          enq(actions.saveStacks, args)
          enq(actions.pruneInputs, args)
          enq(actions.abortStack, args)
          enq(actions.pump, args)
          return {
            context: {
              stacks: cancelPatch(context.stacks, event.stackId, context.now),
              blocked: context.blocked.filter((id) => id !== event.stackId),
            },
          }
        },
        REMOVE: (args, enq) => {
          const { context, event, actions } = args
          enq(actions.removeStored, args)
          enq(actions.abortStack, args)
          enq(actions.pump, args)
          return {
            context: {
              stacks: context.stacks.filter((stack) => stack.id !== event.stackId),
              blocked: context.blocked.filter((id) => id !== event.stackId),
            },
          }
        },
        RETRY_ITEM: (args, enq) => {
          const { context, event, actions } = args
          enq(actions.saveStacks, args)
          enq(actions.pump, args)
          return {
            context: {
              stacks: retryItemPatch(context.stacks, event.stackId, event.itemId),
              blocked: context.blocked.filter((id) => id !== event.stackId),
            },
          }
        },
        RETRY_FAILED: (args, enq) => {
          const { context, event, actions } = args
          enq(actions.saveStacks, args)
          enq(actions.pump, args)
          return {
            context: {
              stacks: retryFailedPatch(context.stacks, event.stackId),
              blocked: context.blocked.filter((id) => id !== event.stackId),
            },
          }
        },
        CONTINUE_WITHOUT_FAILED: (args, enq) => {
          const { context, event, actions } = args
          enq(actions.saveStacks, args)
          enq(actions.pump, args)
          return {
            context: {
              stacks: continueWithoutFailedPatch(context.stacks, event.stackId),
              blocked: context.blocked.filter((id) => id !== event.stackId),
            },
          }
        },
        CLEANUP: (args, enq) => {
          enq(args.actions.cleanupExpired, args)
        },
        CLEANED: (args, enq) => {
          const { context, event, actions } = args
          enq(actions.pump, args)
          return {
            context: {
              stacks: context.stacks.filter((stack) => !event.removed.includes(stack.id)),
              blocked: context.blocked.filter((id) => !event.removed.includes(id)),
            },
          }
        },
        UNIT_PROGRESS: ({ context, event }) => {
          const stacks = context.stacks.map((stack) => {
            if (stack.id !== event.stackId) return stack
            if (event.itemId === "combined") {
              if (stack.combined === undefined) return stack
              return {
                ...stack,
                combined: {
                  ...stack.combined,
                  pct: Math.max(0, Math.min(100, event.pct)),
                  step: event.step,
                },
              }
            }
            return withItem(stack, event.itemId, (item) => ({
              ...item,
              pct: Math.max(0, Math.min(100, event.pct)),
              step: event.step,
            }))
          })
          return { context: { stacks } }
        },
        UNIT_SETTLED: (args, enq) => {
          const { context, event, actions } = args
          enq(actions.saveStacks, args)
          enq(actions.pruneInputs, args)
          enq(actions.pump, args)
          enq(actions.cleanupExpired, args)
          return { context: settledPatch(context, event) }
        },
      },
    },
  },
})
