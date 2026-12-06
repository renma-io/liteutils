import { Cause, Effect, Layer, Option, Schema, Stream } from "effect"
import {
  LEGACY_TRANSFORM_IMPL,
  LEGACY_TRANSFORM_TOOL,
  extensionForFormat,
  itemsFromResult,
  pathStem,
  textItem,
  type Item,
  type PlannedStep,
  type StepRunnerApi,
} from "@liteutils/flow"
import { StepFailure, StepRunner } from "@liteutils/flow"
import {
  decodeValues,
  type Block,
  type ComputeContext,
  type ComputeDefinition,
  type Fields,
  type JobDefinition,
  type Result,
  type TextFormat,
} from "@liteutils/toolkit"
import { ToolError, errorMessage, type ToolRunInput } from "@liteutils/domain"
import { getTool, loadToolDefinition } from "@liteutils/tools-catalog"
import { artifactFile } from "@liteutils/tools-catalog/artifacts"
import { ToolExecutor, type ToolExecutorApi } from "@liteutils/services"
import type { JobWorkerEvent, WorkerJobRequest } from "@liteutils/services"
import type { JobLane, JobPoolApi } from "../workers/JobPool.ts"
import { loadJobDefinition, runJobOnMain } from "../workers/jobRunner.ts"
import { isResult } from "../workers/jobValues.ts"
import { applyFrozenTransform } from "./frozenTransforms.ts"

export interface JobStepOptions {
  /** The pool from `WebLive`; absent during prerender and in unit fixtures. */
  readonly pool?: Pick<JobPoolApi, "run">
  /** Foreground keeps slot 0 for the page; background uses the stack lanes. */
  readonly lane?: JobLane
  readonly loadDefinition?: (implId: string) => Promise<JobDefinition<Fields>>
  readonly nextJobId?: () => string
}

const computeContext = (presetSlug: string): ComputeContext => ({
  now: new Date(),
  random: () => {
    const buffer = new Uint32Array(1)
    globalThis.crypto.getRandomValues(buffer)
    return (buffer[0] ?? 0) / 0x1_0000_0000
  },
  presetSlug,
  locale: typeof navigator === "undefined" ? "en-US" : navigator.language,
})

const readableCause = (cause: Cause.Cause<unknown>): string => {
  const failure = Cause.findErrorOption(cause)
  if (Option.isSome(failure)) {
    const error = failure.value
    if (Schema.is(ToolError)(error)) return errorMessage(error)
    if (error instanceof Error && error.message.trim().length > 0) return error.message
    if (typeof error === "string" && error.trim().length > 0) return error
  }
  const line = Cause.pretty(cause)
    .split("\n")
    .map((entry) => entry.trim())
    .find((entry) => entry.length > 0)
  return line ?? "The step failed without a message."
}

const textOf = (items: ReadonlyArray<Item>, fallback: string): string => {
  const texts = items.flatMap((item) => (item.type === "text" ? [item.text] : []))
  return texts.length > 0 ? texts.join("\n") : fallback
}

const filesOf = (items: ReadonlyArray<Item>): ReadonlyArray<File> =>
  items.flatMap((item) => (item.type === "file" ? [item.file] : []))

const textFormatOf = (items: ReadonlyArray<Item>): TextFormat => {
  const item = items.find((candidate) => candidate.type === "text")
  return item?.type === "text" ? item.format : "text"
}

const asCompute = (value: unknown): ComputeDefinition<Fields> => {
  if (
    typeof value !== "object" ||
    value === null ||
    !("meta" in value) ||
    !("compute" in value) ||
    typeof value.compute !== "function"
  ) {
    throw new Error("The catalog did not return a compute definition.")
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- generated registry boundary
  return value as ComputeDefinition<Fields>
}

const resultFromLegacy = (
  text: string,
  artifacts: ReadonlyArray<import("@liteutils/domain").FileArtifact>,
): Result => {
  const blocks: Array<Block> = []
  for (const artifact of artifacts) {
    const file = artifactFile(artifact.id)
    if (file === undefined) continue
    blocks.push({
      kind: "file",
      name: artifact.name,
      mime: artifact.mime,
      data: new File([file], artifact.name, { type: artifact.mime }),
    })
  }
  return {
    blocks,
    ...(text.length > 0 ? { primaryText: text } : {}),
  }
}

const runCompute = async (
  step: PlannedStep,
  values: Readonly<Record<string, unknown>>,
  items: ReadonlyArray<Item>,
  signal: AbortSignal,
): Promise<{ readonly result: Result; readonly items: ReadonlyArray<Item> }> => {
  if (signal.aborted) throw new StepFailure({ message: "The step was cancelled." })
  const definition = asCompute(await loadToolDefinition(step.tool))
  const raw: Record<string, unknown> = { ...values }
  const primaryKey = Object.entries(definition.meta.fields).find(
    ([, field]) => field.type === "text" && field.primary === true,
  )?.[0]
  if (primaryKey !== undefined) {
    raw[primaryKey] = textOf(items, "")
  }
  const decoded = decodeValues(definition.meta.fields, raw)
  if (decoded.issues.length > 0) {
    throw new StepFailure({
      message: decoded.issues.map((issue) => `${issue.field}: ${issue.message}`).join("; "),
    })
  }
  let result: Result
  try {
    result = definition.compute(decoded.values, computeContext(step.tool))
  } catch (error) {
    throw new StepFailure({
      message: error instanceof Error ? error.message : "The calculation could not finish.",
    })
  }
  const firstText = items.find((item) => item.type === "text")
  return {
    result,
    items: itemsFromResult(result, {
      source: items[0]?.source ?? "",
      ...(firstText?.type === "text" ? { path: firstText.path } : {}),
      format: definition.meta.output ?? "text",
    }),
  }
}

let jobSequence = 0

const nextJobId = (): string => {
  jobSequence += 1
  return `flow-job-${Date.now().toString(36)}-${jobSequence}`
}

/**
 * Turn a job result into the items the next step consumes. File blocks carry
 * their produced names; a text result keeps the input text naming hint or gets
 * the input file's stem with the produced format's extension.
 */
const itemsOfJobResult = (
  result: Result,
  items: ReadonlyArray<Item>,
  definition: JobDefinition<Fields>,
): ReadonlyArray<Item> => {
  const source = items[0]?.source ?? ""
  const firstText = items.find((item) => item.type === "text")
  const firstFile = items.find((item) => item.type === "file")
  const produces = definition.meta.produces
  const format =
    firstText?.type === "text"
      ? firstText.format
      : produces.type === "text"
        ? produces.format
        : "text"
  const path =
    firstText?.type === "text"
      ? firstText.path
      : firstFile?.type === "file"
        ? `${pathStem(firstFile.path)}.${extensionForFormat(format)}`
        : undefined
  return itemsFromResult(result, {
    source,
    format,
    ...(path === undefined ? {} : { path }),
  })
}

const collectJobEvents = (
  events: Stream.Stream<JobWorkerEvent, ToolError>,
  progress: (pct: number, stage: string) => void,
): Effect.Effect<ReadonlyArray<JobWorkerEvent>, StepFailure> =>
  events.pipe(
    Stream.tap((event) =>
      Effect.sync(() => {
        if (event.type === "progress") progress(event.pct, event.stage)
      }),
    ),
    Stream.runCollect,
    Effect.catchCause((cause) => Effect.fail(new StepFailure({ message: readableCause(cause) }))),
  )

const runJob = (
  step: PlannedStep,
  values: Readonly<Record<string, unknown>>,
  items: ReadonlyArray<Item>,
  signal: AbortSignal,
  progress: (pct: number, stage: string) => void,
  options: JobStepOptions,
): Effect.Effect<{ readonly result: Result; readonly items: ReadonlyArray<Item> }, StepFailure> =>
  Effect.gen(function* () {
    if (signal.aborted) return yield* new StepFailure({ message: "The step was cancelled." })
    const load = options.loadDefinition ?? loadJobDefinition
    const definition = yield* Effect.tryPromise({
      try: () => load(step.impl),
      catch: (cause) =>
        new StepFailure({
          message:
            cause instanceof Error && cause.message.trim().length > 0
              ? cause.message
              : `The job “${step.tool}” could not be loaded.`,
        }),
    })
    const request: WorkerJobRequest = {
      type: "job",
      jobId: (options.nextJobId ?? nextJobId)(),
      implId: step.impl,
      files: [...filesOf(items)],
      values: { ...values },
      presetSlug: step.tool,
    }
    let events: ReadonlyArray<JobWorkerEvent>
    if (definition.runsIn === "worker") {
      const pool = options.pool
      if (pool === undefined) {
        return yield* new StepFailure({
          message: `The job worker pool is not available for “${step.tool}”.`,
        })
      }
      events = yield* collectJobEvents(pool.run(request, options.lane ?? "foreground"), progress)
    } else {
      events = yield* collectJobEvents(runJobOnMain(request, definition), progress)
    }
    let result: Result | undefined
    for (const event of events) {
      if (event.type === "failed") {
        return yield* new StepFailure({ message: event.message })
      }
      if (event.type === "result" && isResult(event.result)) result = event.result
    }
    if (result === undefined) {
      return yield* new StepFailure({
        message: `The job “${step.tool}” did not return a result.`,
      })
    }
    return { result, items: itemsOfJobResult(result, items, definition) }
  })

const runTransform = (
  step: PlannedStep,
  values: Readonly<Record<string, unknown>>,
  items: ReadonlyArray<Item>,
  fallbackText: string,
): { readonly result: Result; readonly items: ReadonlyArray<Item> } => {
  const text = applyFrozenTransform(values, textOf(items, fallbackText))
  const source = items[0]?.source ?? ""
  const path = items.find((item) => item.type === "text")?.path
  const next = textItem({
    text,
    format: "text",
    source,
    ...(path === undefined ? {} : { path }),
  })
  return {
    result: { blocks: [], primaryText: text },
    items: [next],
  }
}

const runLegacy = (
  executor: ToolExecutorApi,
  step: PlannedStep,
  values: Readonly<Record<string, unknown>>,
  items: ReadonlyArray<Item>,
  fallbackText: string,
): Effect.Effect<{ readonly result: Result; readonly items: ReadonlyArray<Item> }, StepFailure> =>
  Effect.gen(function* () {
    const tool = getTool(step.tool)
    if (tool === undefined) {
      return yield* new StepFailure({ message: `Unknown tool “${step.tool}”.` })
    }
    const text = textOf(items, fallbackText)
    const input: ToolRunInput = {
      toolSlug: step.tool,
      engineId: tool.engineId,
      files: filesOf(items),
      text,
      options: { text, ...values },
    }
    const events = yield* executor.run(input).pipe(
      Stream.runCollect,
      Effect.catchCause((cause) => Effect.fail(new StepFailure({ message: readableCause(cause) }))),
    )
    let output = text
    let artifacts: ReadonlyArray<import("@liteutils/domain").FileArtifact> = []
    for (const event of events) {
      if (event.type !== "OUTPUTS") continue
      output = event.text
      artifacts = event.outputs
    }
    const result = resultFromLegacy(output, artifacts)
    const textPath = items.find((item) => item.type === "text")?.path
    return {
      result,
      items: itemsFromResult(result, {
        source: items[0]?.source ?? "",
        ...(textPath === undefined ? {} : { path: textPath }),
        format: textFormatOf(items),
      }),
    }
  })

export const makeStepRunner = (
  executor: ToolExecutorApi,
  jobOptions: JobStepOptions = {},
): StepRunnerApi =>
  StepRunner.of({
    run: (step, values, items, ctx) => {
      if (step.impl === LEGACY_TRANSFORM_IMPL || step.tool === LEGACY_TRANSFORM_TOOL) {
        if (ctx.signal.aborted) {
          return Effect.fail(new StepFailure({ message: "The step was cancelled." }))
        }
        return Effect.sync(() => runTransform(step, values, items, ctx.text ?? ""))
      }
      if (step.kind === "compute") {
        return Effect.tryPromise({
          try: () => runCompute(step, values, items, ctx.signal),
          catch: (error) =>
            error instanceof StepFailure
              ? error
              : new StepFailure({
                  message:
                    error instanceof Error ? error.message : "The calculation could not finish.",
                }),
        })
      }
      if (step.kind === "job") {
        return runJob(step, values, items, ctx.signal, ctx.progress, jobOptions)
      }
      return runLegacy(executor, step, values, items, ctx.text ?? "")
    },
  })

/** The one-step flow behind a job page; only jobs reach this runner. */
export const makeJobStepRunner = (jobOptions: JobStepOptions): StepRunnerApi =>
  StepRunner.of({
    run: (step, values, items, ctx) =>
      step.kind === "job"
        ? runJob(step, values, items, ctx.signal, ctx.progress, jobOptions)
        : Effect.fail(new StepFailure({ message: `“${step.tool}” is not a job step.` })),
  })

export const stepRunnerLayer: Layer.Layer<StepRunner, never, ToolExecutor> = Layer.effect(
  StepRunner,
  Effect.map(ToolExecutor, (executor) => makeStepRunner(executor)),
)

/** Re-export helpers the command adapters share. */
export { itemsFromResult, textOf, filesOf }
