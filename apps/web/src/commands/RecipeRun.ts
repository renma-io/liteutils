import { Command } from "effect/ui"
import { Cause, Effect, Option, Schema, Stream } from "effect"
import {
  fileItem,
  plan,
  RecipeSchema,
  runFlow,
  StepRunner,
  textItem,
  type FlowEvent,
  type Item,
  type Recipe,
} from "@liteutils/flow"
import { FileWorkspace, ToolExecutor, type ToolExecutorApi } from "@liteutils/services"
import { getTool } from "@liteutils/tools-catalog"
import type { JobStepOptions } from "../flow/stepRunner.ts"
import { makeStepRunner } from "../flow/stepRunner.ts"
import { flowInputFor } from "../flow/legacy.ts"
import { JobPool } from "../workers/JobPool.ts"
import { publishRecipeRunEvent, type RecipeRunLiveEvent } from "../recipes/runBus.ts"

export const RecipeRunStep = Schema.Struct({
  stepId: Schema.String,
  status: Schema.Literals(["done", "failed"]),
  message: Schema.String,
  result: Schema.optional(Schema.Unknown),
})
export type RecipeRunStep = typeof RecipeRunStep.Type

export const RecipeRunResult = Schema.Struct({
  ok: Schema.Boolean,
  text: Schema.String,
  steps: Schema.Array(RecipeRunStep),
})
export type RecipeRunResult = typeof RecipeRunResult.Type

export const RecipeRunOverrides = Schema.Record(
  Schema.String,
  Schema.Record(Schema.String, Schema.Unknown),
)
export type RecipeRunOverrides = typeof RecipeRunOverrides.Type

/** Merge the ask-on-run values into a copy of the saved recipe. */
export const applyRecipeOverrides = (recipe: Recipe, overrides: RecipeRunOverrides): Recipe => ({
  ...recipe,
  steps: recipe.steps.map((step) => {
    const values = overrides[step.id]
    return values === undefined || Object.keys(values).length === 0
      ? step
      : { ...step, values: { ...step.values, ...values } }
  }),
})

const itemsFor = (
  input: ReturnType<typeof flowInputFor>,
  text: string,
  files: ReadonlyArray<File>,
): ReadonlyArray<Item> => {
  switch (input.type) {
    case "text":
      return [textItem({ text, source: "" })]
    case "files":
      return files.map((file) => fileItem({ file, source: "", path: file.name }))
    case "none":
      return []
    default:
      return []
  }
}

const failureMessage = (cause: Cause.Cause<unknown>, fallback: string): string => {
  const failure = Cause.findErrorOption(cause)
  if (Option.isSome(failure)) {
    const error = failure.value
    if (error instanceof Error && error.message.trim().length > 0) return error.message
    if (typeof error === "string" && error.trim().length > 0) return error
  }
  const line = Cause.pretty(cause)
    .split("\n")
    .map((entry) => entry.trim())
    .find((entry) => entry.length > 0)
  return line ?? fallback
}

const liveEvent = (event: FlowEvent): RecipeRunLiveEvent => {
  switch (event.type) {
    case "StepStarted":
      return { type: "started", stepId: event.stepId, pct: 0, stage: "Starting", message: "" }
    case "StepProgress":
      return {
        type: "progress",
        stepId: event.stepId,
        pct: Math.max(0, Math.min(100, event.pct)),
        stage: event.stage,
        message: "",
      }
    case "StepDone":
      return { type: "done", stepId: event.stepId, pct: 100, stage: "Done", message: "" }
    case "StepFailed":
      return {
        type: "failed",
        stepId: event.stepId,
        pct: 100,
        stage: "Failed",
        message: event.message,
      }
    case "FlowDone":
      return { type: "flow-done", stepId: "", pct: 100, stage: "Done", message: "" }
    default: {
      const exhaustive: never = event
      return exhaustive
    }
  }
}

const collect = (
  events: ReadonlyArray<FlowEvent>,
  recipe: Recipe,
  fallbackText: string,
): RecipeRunResult => {
  const steps: Array<RecipeRunStep> = []
  let text = fallbackText
  for (const event of events) {
    if (event.type === "StepDone") {
      if (event.result.primaryText !== undefined) text = event.result.primaryText
      steps.push({
        stepId: event.stepId,
        status: "done",
        message: "",
        result: event.result,
      })
    } else if (event.type === "StepFailed") {
      steps.push({
        stepId: event.stepId,
        status: "failed",
        message: event.message,
      })
    }
  }
  // The page shows one row per saved step; keep the last status for a step
  // that ran once per item.
  const byStep = new Map<string, RecipeRunStep>()
  for (const step of steps) byStep.set(step.stepId, step)
  const ordered = recipe.steps.flatMap((step) => {
    const row = byStep.get(step.id)
    return row === undefined ? [] : [row]
  })
  return {
    ok: !steps.some((step) => step.status === "failed"),
    text,
    steps: ordered,
  }
}

const run = (
  executor: ToolExecutorApi,
  jobs: JobStepOptions | undefined,
  recipe: Recipe,
  text: string,
  files: ReadonlyArray<File>,
  overrides: RecipeRunOverrides,
): Effect.Effect<RecipeRunResult> =>
  Effect.gen(function* () {
    const withOverrides = applyRecipeOverrides(recipe, overrides)
    const input = flowInputFor(
      withOverrides.steps,
      text,
      files.map((file) => file.name),
    )
    if (input.type === "files" && files.length === 0) {
      return {
        ok: false,
        text,
        steps: [
          {
            stepId: withOverrides.steps[0]?.id ?? "",
            status: "failed" as const,
            message: "This recipe starts from files. Add at least one file first.",
          },
        ],
      }
    }
    const flowPlan = plan(withOverrides.steps, getTool, input)
    const issue = flowPlan.issues[0]
    if (issue !== undefined) {
      return {
        ok: false,
        text,
        steps: [
          {
            stepId: issue.stepId,
            status: "failed" as const,
            message: issue.message,
          },
        ],
      }
    }
    const values = new Map(withOverrides.steps.map((step) => [step.id, step.values]))
    const events: Array<FlowEvent> = []
    yield* runFlow(flowPlan, values, itemsFor(input, text, files), {
      fanIn: "stop",
      ...(text.length === 0 ? {} : { text }),
    }).pipe(
      Stream.tap((event) => publishRecipeRunEvent(liveEvent(event))),
      Stream.runForEach((event) =>
        Effect.sync(() => {
          events.push(event)
        }),
      ),
      Effect.provideService(StepRunner, makeStepRunner(executor, jobs)),
    )
    return collect(events, withOverrides, text)
  })

export class RecipeRunOne extends Command.Service<RecipeRunOne>()("@liteutils/web/RecipeRunOne", {
  args: {
    recipe: RecipeSchema,
    text: Schema.String,
    ids: Schema.Array(Schema.String),
    overrides: RecipeRunOverrides,
  },
  success: RecipeRunResult,
}) {
  static readonly layer = RecipeRunOne.toLayer(
    Effect.gen(function* () {
      const executor = yield* ToolExecutor
      const workspace = yield* Effect.serviceOption(FileWorkspace)
      const pool = yield* Effect.serviceOption(JobPool)
      const jobs: JobStepOptions | undefined = Option.isSome(pool)
        ? { pool: pool.value }
        : undefined
      return ({ recipe, text, ids, overrides }) =>
        Effect.gen(function* () {
          const files =
            ids.length === 0 || Option.isNone(workspace)
              ? []
              : yield* workspace.value.resolveFiles([...ids])
          return yield* run(executor, jobs, recipe, text, files, overrides)
        }).pipe(
          Effect.catchCause((cause) =>
            Effect.succeed({
              ok: false,
              text,
              steps: [
                {
                  stepId: "",
                  status: "failed" as const,
                  message: failureMessage(cause, "The recipe could not run."),
                },
              ],
            }),
          ),
        )
    }),
  )
}
