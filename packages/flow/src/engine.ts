import { Context, Effect, Schema, Stream } from "effect"
import type { Result } from "@liteutils/toolkit"
import { fileItem, formatForMime, formatForPath, pathStem, type Item } from "./item.ts"
import type { Plan, PlannedStep } from "./plan.ts"

export class StepFailure extends Schema.TaggedError<
  StepFailure,
  { readonly brand: unique symbol }
>()("StepFailure", {
  message: Schema.String,
}) {}

/**
 * The web app provides this service: compute steps run in the view, jobs in
 * the worker pool, and legacy steps through the frozen executor.
 */
export interface StepRunnerApi {
  readonly run: (
    step: PlannedStep,
    values: Readonly<Record<string, unknown>>,
    items: ReadonlyArray<Item>,
    ctx: {
      readonly signal: AbortSignal
      readonly progress: (pct: number, stage: string) => void
      /**
       * Transitional: the old stack page keeps one shared text value beside
       * its files. New steps get their text from an item instead.
       */
      readonly text?: string
    },
  ) => Effect.Effect<{ readonly result: Result; readonly items: ReadonlyArray<Item> }, StepFailure>
}

export class StepRunner extends Context.Service<StepRunner, StepRunnerApi>()(
  "@liteutils/flow/StepRunner",
) {}

export type FlowEvent =
  | { readonly type: "StepStarted"; readonly stepId: string; readonly source: string }
  | {
      readonly type: "StepProgress"
      readonly stepId: string
      readonly source: string
      readonly pct: number
      readonly stage: string
    }
  | {
      readonly type: "StepDone"
      readonly stepId: string
      readonly source: string
      readonly result: Result
      readonly items: ReadonlyArray<Item>
    }
  | {
      readonly type: "StepFailed"
      readonly stepId: string
      readonly source: string
      readonly message: string
    }
  | { readonly type: "FlowDone"; readonly items: ReadonlyArray<Item> }

export interface RunFlowOptions {
  readonly fanIn: "stop" | "skip-failed"
  /** Transitional v1 shared text for the old stack page. */
  readonly text?: string
}

const MIME_FOR_FORMAT: Readonly<Record<string, string>> = {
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
  text: "text/plain",
}

const adaptItems = (
  items: ReadonlyArray<Item>,
  adapt: PlannedStep["adapt"],
): Effect.Effect<ReadonlyArray<Item>, StepFailure> => {
  if (adapt === "none") return Effect.succeed(items)
  if (adapt === "file-to-text") {
    return Effect.forEach(
      items,
      (item) =>
        Effect.gen(function* () {
          if (item.type === "text") return item
          const text = yield* Effect.tryPromise({
            try: () => item.file.text(),
            catch: () =>
              new StepFailure({ message: `${item.file.name} could not be read as text.` }),
          })
          return {
            type: "text" as const,
            id: item.id,
            source: item.source,
            format: formatForMime(item.file.type, item.path, formatForPath(item.path)),
            text,
            path: `${pathStem(item.path)}.txt`,
          }
        }),
      { concurrency: 1 },
    )
  }
  return Effect.succeed(
    items.flatMap((item): ReadonlyArray<Item> => {
      if (item.type === "file") return [item]
      const extension =
        item.format === "markdown" ? "md" : item.format === "tsv" ? "tsv" : item.format
      const file = new File([item.text], `${pathStem(item.path)}.${extension}`, {
        type: MIME_FOR_FORMAT[item.format] ?? "text/plain",
      })
      return [fileItem({ file, source: item.source, path: file.name })]
    }),
  )
}

const runOne = (
  runner: StepRunnerApi,
  step: PlannedStep,
  values: Readonly<Record<string, unknown>>,
  items: ReadonlyArray<Item>,
  ctx: RunFlowOptions,
  signal: AbortSignal,
  progress: (pct: number, stage: string) => void,
) =>
  runner.run(step, values, items, {
    signal,
    progress,
    ...(ctx.text === undefined ? {} : { text: ctx.text }),
  })

/**
 * Run a plan. A failure ends only that item's lineage; `stop` then settles the
 * flow with the survivors, while `skip-failed` keeps going. The events are
 * collected before they are emitted because every current caller runs the
 * flow to completion; Phase 6 can lift this to a push stream without changing
 * the event contract.
 */
export const runFlow = (
  plan: Plan,
  values: ReadonlyMap<string, Readonly<Record<string, unknown>>>,
  inputs: ReadonlyArray<Item>,
  options: RunFlowOptions,
): Stream.Stream<FlowEvent, never, StepRunner> =>
  Stream.unwrap(
    Effect.gen(function* () {
      const runner = yield* StepRunner
      const events: Array<FlowEvent> = []
      const signal = yield* Effect.abortSignal
      let active: ReadonlyArray<Item> = inputs

      for (const step of plan.steps) {
        const stepValues = values.get(step.stepId) ?? {}
        const adapted = yield* adaptItems(active, step.adapt).pipe(
          Effect.catch((failure) =>
            Effect.sync(() => {
              events.push({
                type: "StepFailed",
                stepId: step.stepId,
                source: "",
                message: failure.message,
              })
              return [] as ReadonlyArray<Item>
            }),
          ),
        )
        const firstStep = plan.steps[0]?.stepId === step.stepId
        const runEmpty = adapted.length === 0 && firstStep
        if (adapted.length === 0 && !runEmpty) {
          active = []
          if (options.fanIn === "stop") break
          continue
        }

        const success: Array<Item> = []
        const failures: Array<{ readonly source: string; readonly message: string }> = []

        if (step.mode === "each") {
          const units: ReadonlyArray<ReadonlyArray<Item>> = runEmpty
            ? [[]]
            : adapted.map((item) => [item])
          for (const unit of units) {
            const item = unit[0]
            const source = item?.source ?? ""
            events.push({ type: "StepStarted", stepId: step.stepId, source })
            const outcome = yield* runOne(
              runner,
              step,
              stepValues,
              unit,
              options,
              signal,
              (pct, stage) =>
                events.push({
                  type: "StepProgress",
                  stepId: step.stepId,
                  source,
                  pct,
                  stage,
                }),
            ).pipe(
              Effect.match({
                onFailure: (failure) => ({ ok: false as const, message: failure.message }),
                onSuccess: (value) => ({ ok: true as const, value }),
              }),
            )
            if (outcome.ok) {
              success.push(...outcome.value.items)
              events.push({
                type: "StepDone",
                stepId: step.stepId,
                source,
                result: outcome.value.result,
                items: outcome.value.items,
              })
            } else {
              failures.push({ source, message: outcome.message })
              events.push({
                type: "StepFailed",
                stepId: step.stepId,
                source,
                message: outcome.message,
              })
            }
          }
        } else {
          const source = adapted[0]?.source ?? ""
          events.push({ type: "StepStarted", stepId: step.stepId, source })
          const outcome = yield* runOne(
            runner,
            step,
            stepValues,
            adapted,
            options,
            signal,
            (pct, stage) =>
              events.push({ type: "StepProgress", stepId: step.stepId, source, pct, stage }),
          ).pipe(
            Effect.match({
              onFailure: (failure) => ({ ok: false as const, message: failure.message }),
              onSuccess: (value) => ({ ok: true as const, value }),
            }),
          )
          if (outcome.ok) {
            success.push(...outcome.value.items)
            events.push({
              type: "StepDone",
              stepId: step.stepId,
              source,
              result: outcome.value.result,
              items: outcome.value.items,
            })
          } else {
            failures.push({ source, message: outcome.message })
            events.push({
              type: "StepFailed",
              stepId: step.stepId,
              source,
              message: outcome.message,
            })
          }
        }

        active = success
        if (failures.length > 0 && options.fanIn === "stop") {
          events.push({ type: "FlowDone", items: success })
          return Stream.fromIterable(events)
        }
      }

      events.push({ type: "FlowDone", items: active })
      return Stream.fromIterable(events)
    }),
  )
