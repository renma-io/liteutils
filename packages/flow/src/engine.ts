import { Cause, Context, Effect, Queue, Schema, Stream } from "effect"
import type { Result } from "@liteutils/toolkit"
import {
  extensionForFormat,
  fileItem,
  formatForMime,
  formatForPath,
  pathStem,
  type Item,
} from "./item.ts"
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
      const path = `${pathStem(item.path)}.${extensionForFormat(item.format)}`
      const fileName = path.split("/").at(-1) ?? path
      const file = new File([item.text], fileName, {
        type: MIME_FOR_FORMAT[item.format] ?? "text/plain",
      })
      return [fileItem({ file, source: item.source, path })]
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

const runPlanLoop = (
  runner: StepRunnerApi,
  plan: Plan,
  values: ReadonlyMap<string, Readonly<Record<string, unknown>>>,
  inputs: ReadonlyArray<Item>,
  options: RunFlowOptions,
  signal: AbortSignal,
  queue: Queue.Queue<FlowEvent, Cause.Done>,
): Effect.Effect<void> =>
  Effect.gen(function* () {
    const emit = (event: FlowEvent): void => {
      Queue.offerUnsafe(queue, event)
    }
    let active: ReadonlyArray<Item> = inputs

    for (const step of plan.steps) {
      const stepValues = values.get(step.stepId) ?? {}
      const adapted = yield* adaptItems(active, step.adapt).pipe(
        Effect.catch((failure) =>
          Effect.sync(() => {
            emit({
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
          emit({ type: "StepStarted", stepId: step.stepId, source })
          const outcome = yield* runOne(
            runner,
            step,
            stepValues,
            unit,
            options,
            signal,
            (pct, stage) =>
              emit({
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
            emit({
              type: "StepDone",
              stepId: step.stepId,
              source,
              result: outcome.value.result,
              items: outcome.value.items,
            })
          } else {
            failures.push({ source, message: outcome.message })
            emit({
              type: "StepFailed",
              stepId: step.stepId,
              source,
              message: outcome.message,
            })
          }
        }
      } else {
        const source = adapted[0]?.source ?? ""
        emit({ type: "StepStarted", stepId: step.stepId, source })
        const outcome = yield* runOne(
          runner,
          step,
          stepValues,
          adapted,
          options,
          signal,
          (pct, stage) => emit({ type: "StepProgress", stepId: step.stepId, source, pct, stage }),
        ).pipe(
          Effect.match({
            onFailure: (failure) => ({ ok: false as const, message: failure.message }),
            onSuccess: (value) => ({ ok: true as const, value }),
          }),
        )
        if (outcome.ok) {
          success.push(...outcome.value.items)
          emit({
            type: "StepDone",
            stepId: step.stepId,
            source,
            result: outcome.value.result,
            items: outcome.value.items,
          })
        } else {
          failures.push({ source, message: outcome.message })
          emit({
            type: "StepFailed",
            stepId: step.stepId,
            source,
            message: outcome.message,
          })
        }
      }

      active = success
      if (failures.length > 0 && options.fanIn === "stop") {
        emit({ type: "FlowDone", items: success })
        return
      }
    }

    emit({ type: "FlowDone", items: active })
  })

/**
 * Run a plan as a live event stream. A failure ends only that item's lineage;
 * `stop` then settles the flow with the survivors, while `skip-failed` keeps
 * going. The stream is scoped to its consumer, so cancelling the consumer
 * interrupts the running step (the worker pool releases and cancels its slot).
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
      return Stream.callback<FlowEvent>((queue) =>
        Effect.gen(function* () {
          const signal = yield* Effect.abortSignal
          yield* Effect.forkScoped(
            runPlanLoop(runner, plan, values, inputs, options, signal, queue).pipe(
              Effect.catchCause((cause) =>
                Cause.hasInterrupts(cause)
                  ? Effect.void
                  : Effect.sync(() => {
                      Queue.failCauseUnsafe(queue, cause)
                    }),
              ),
              Effect.ensuring(Effect.sync(() => Queue.endUnsafe(queue))),
            ),
          )
        }),
      )
    }),
  )
