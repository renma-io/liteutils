import { Command } from "effect/ui"
import { Cause, Effect, Option, Schema } from "effect"
import { errorMessage, FileArtifact, type ToolError } from "@liteutils/domain"
import { getTool } from "@liteutils/tools-catalog"
import { artifactOf } from "@liteutils/tools-catalog/core"
import {
  FileWorkspace,
  ToolExecutor,
  type FileWorkspaceApi,
  type ToolExecutorApi,
} from "@liteutils/services"
import {
  fileItem,
  textItem,
  type FlowEvent,
  type Item,
  type Recipe as FlowRecipe,
} from "@liteutils/flow"
import {
  Recipe,
  RecipeStep,
  deleteRecipe,
  listRecipes,
  outputFileFor,
  saveRecipe,
} from "../recipeStore.ts"
import { transformLabel } from "../recipeTransforms.ts"
import {
  firstFailure,
  flowInputFor,
  legacyStepName,
  normalizeLegacySteps,
  planRecipe,
  plannedStepName,
  resultArtifacts,
  resultText,
  runPlan,
} from "../flow/legacy.ts"
import type { JobStepOptions } from "../flow/stepRunner.ts"
import { JobPool } from "../workers/JobPool.ts"

const RecipeLog = Schema.Struct({
  toolName: Schema.String,
  status: Schema.Literals(["done", "failed"]),
  detail: Schema.String,
})
export type RecipeLog = typeof RecipeLog.Type

const RecipeResult = Schema.Struct({
  text: Schema.String,
  logs: Schema.Array(RecipeLog),
  artifacts: Schema.Array(FileArtifact),
})
export type RecipeResult = typeof RecipeResult.Type

interface StepOutcome {
  readonly ok: boolean
  readonly name: string
  readonly text: string
  readonly artifacts: ReadonlyArray<FileArtifact>
  readonly message: string
}

const readableFailure = (cause: Cause.Cause<ToolError>): string => {
  const failure = Cause.findErrorOption(cause)
  if (Option.isSome(failure)) return errorMessage(failure.value)
  const line = Cause.pretty(cause)
    .split("\n")
    .map((entry) => entry.trim())
    .find((entry) => entry.length > 0)
  return line ?? "The step failed without a message."
}

const stepName = (step: RecipeStep): string => {
  if (step.kind === "output") return "Output file"
  if (step.kind === "transform") {
    return `Transform · ${transformLabel(step.options["operation"] ?? "trim")}`
  }
  return getTool(step.toolSlug)?.name ?? step.toolSlug
}

const doneDetail = (index: number, outcome: StepOutcome): string => {
  const files = outcome.artifacts.length
  if (files > 0) {
    return `Step ${index + 1} produced ${files} file${files === 1 ? "" : "s"}.`
  }
  return `Step ${index + 1} produced ${outcome.text.length.toLocaleString()} characters for the next step.`
}

const failedDetail = (index: number, outcome: StepOutcome): string =>
  `Step ${index + 1} (${outcome.name}) failed. ${outcome.message}`

const isOutput = (step: RecipeStep): boolean => (step.kind ?? "tool") === "output"

const filesFor = (
  workspace: FileWorkspaceApi | undefined,
  ids: ReadonlyArray<string> | undefined,
) =>
  Effect.gen(function* () {
    if (workspace === undefined || ids === undefined || ids.length === 0) {
      return [] as ReadonlyArray<File>
    }
    return yield* workspace.resolveFiles(ids)
  })

const itemsFor = (
  input: ReturnType<typeof flowInputFor>,
  text: string,
  files: ReadonlyArray<File>,
  source = "",
): ReadonlyArray<Item> => {
  switch (input.type) {
    case "text":
      return [textItem({ text, source })]
    case "files":
      return files.map((file) => fileItem({ file, source, path: file.name }))
    case "none":
      return []
  }
}

const outputOutcome = (step: RecipeStep, text: string): StepOutcome => {
  const artifact = artifactOf(outputFileFor(step, text))
  return { ok: true, name: "Output file", text, artifacts: [artifact], message: "" }
}

const outcomeFromEvents = (events: ReadonlyArray<FlowEvent>, fallbackText: string): StepOutcome => {
  const failure = firstFailure(events)
  if (failure !== undefined) {
    return { ok: false, name: "Step", text: fallbackText, artifacts: [], message: failure }
  }
  const done = events.findLast((event) => event.type === "StepDone")
  if (done?.type !== "StepDone") {
    return {
      ok: false,
      name: "Step",
      text: fallbackText,
      artifacts: [],
      message: "The step did not report a result.",
    }
  }
  return {
    ok: true,
    name: "Step",
    text: resultText(done.result),
    artifacts: resultArtifacts(done.result),
    message: "",
  }
}

const runSingleStep = (
  executor: ToolExecutorApi,
  workspace: FileWorkspaceApi | undefined,
  step: RecipeStep,
  text: string,
  ids: ReadonlyArray<string> | undefined,
  jobs: JobStepOptions | undefined,
): Effect.Effect<StepOutcome> => {
  const name = stepName(step)
  return Effect.gen(function* () {
    if (isOutput(step)) return outputOutcome(step, text)

    const normalized = yield* Effect.promise(() => normalizeLegacySteps([step]))
    const input = flowInputFor(normalized.steps, text, ids ?? [])
    const files = yield* filesFor(workspace, ids)
    if (input.type === "files" && files.length === 0) {
      return {
        ok: false,
        name,
        text,
        artifacts: [],
        message: "This step needs a file, but no file is staged.",
      }
    }
    const flowPlan = planRecipe(normalized, input)
    const issue = flowPlan.issues[0]
    if (issue !== undefined) {
      return { ok: false, name, text, artifacts: [], message: issue.message }
    }
    const events = yield* runPlan(
      executor,
      flowPlan,
      normalized,
      itemsFor(input, text, files),
      text,
      jobs,
    )
    const outcome = outcomeFromEvents(events, text)
    return { ...outcome, name }
  }).pipe(
    Effect.catchCause((cause) =>
      Effect.succeed({
        ok: false,
        name,
        text,
        artifacts: [],
        message: readableFailure(cause),
      }),
    ),
  )
}

const chainLogs = (
  events: ReadonlyArray<FlowEvent>,
  flowRecipe: FlowRecipe,
  steps: ReadonlyArray<RecipeStep>,
): {
  readonly logs: ReadonlyArray<RecipeLog>
  readonly text: string
  readonly artifacts: ReadonlyArray<FileArtifact>
} => {
  const original = new Map(steps.map((step) => [step.id, step]))
  const logs: Array<RecipeLog> = []
  let text = ""
  let artifacts: ReadonlyArray<FileArtifact> = []
  for (const event of events) {
    if (event.type === "StepDone") {
      text = resultText(event.result)
      const produced = resultArtifacts(event.result)
      if (produced.length > 0) artifacts = produced
      const done = [...flowRecipe.steps].find((step) => step.id === event.stepId)
      const name =
        done === undefined
          ? "Step"
          : plannedStepName(
              {
                stepId: done.id,
                tool: done.tool,
                impl: done.impl,
                kind: "legacy",
                mode: "each",
                adapt: "none",
              },
              original,
            )
      logs.push({
        toolName: name,
        status: "done",
        detail: `${text.length.toLocaleString()} characters handed to the next step`,
      })
    } else if (event.type === "StepFailed") {
      const failed = original.get(event.stepId)
      logs.push({
        toolName: failed === undefined ? "Step" : legacyStepName(failed),
        status: "failed",
        detail: event.message,
      })
      break
    }
  }
  return { logs, text, artifacts }
}

const runChain = (
  executor: ToolExecutorApi,
  steps: ReadonlyArray<RecipeStep>,
  text: string,
  jobs: JobStepOptions | undefined,
): Effect.Effect<RecipeResult> =>
  Effect.gen(function* () {
    const flowRecipe = yield* Effect.promise(() => normalizeLegacySteps(steps))
    const input = flowInputFor(flowRecipe.steps, text, [])
    const items = itemsFor(input, text, [])
    const flowPlan = planRecipe(flowRecipe, input)
    const issue = flowPlan.issues[0]
    if (issue !== undefined) {
      return {
        text,
        logs: [
          {
            toolName: "Recipe",
            status: "failed" as const,
            detail: issue.message,
          },
        ],
        artifacts: [] as ReadonlyArray<FileArtifact>,
      }
    }
    const events = yield* runPlan(executor, flowPlan, flowRecipe, items, text, jobs)
    const chained = chainLogs(events, flowRecipe, steps)
    const outputStep = steps.find((step) => (step.kind ?? "tool") === "output")
    if (outputStep !== undefined && firstFailure(events) === undefined) {
      const artifact = artifactOf(outputFileFor(outputStep, chained.text))
      return {
        text: chained.text,
        logs: [
          ...chained.logs,
          {
            toolName: "Output file",
            status: "done" as const,
            detail: `${chained.text.length.toLocaleString()} characters handed to the next step`,
          },
        ],
        artifacts: [artifact],
      }
    }
    return {
      text: chained.text.length > 0 ? chained.text : text,
      logs: chained.logs,
      artifacts: [...chained.artifacts],
    }
  }).pipe(
    Effect.catchCause((cause) =>
      Effect.succeed({
        text,
        logs: [
          {
            toolName: "Recipe",
            status: "failed" as const,
            detail: readableFailure(cause),
          },
        ],
        artifacts: [],
      }),
    ),
  )

export class RecipeList extends Command.Service<RecipeList>()("@liteutils/web/RecipeList", {
  args: {},
  success: Schema.Array(Recipe),
}) {
  static readonly layer = RecipeList.toLayer(Effect.succeed(() => Effect.sync(() => listRecipes())))
}

export class RecipeSave extends Command.Service<RecipeSave>()("@liteutils/web/RecipeSave", {
  args: { recipe: Recipe },
  success: Schema.Array(Recipe),
}) {
  static readonly layer = RecipeSave.toLayer(
    Effect.succeed(({ recipe }) => Effect.sync(() => saveRecipe(recipe))),
  )
}

export class RecipeDelete extends Command.Service<RecipeDelete>()("@liteutils/web/RecipeDelete", {
  args: { id: Schema.String },
  success: Schema.Array(Recipe),
}) {
  static readonly layer = RecipeDelete.toLayer(
    Effect.succeed(({ id }) => Effect.sync(() => deleteRecipe(id))),
  )
}

export class RecipeRun extends Command.Service<RecipeRun>()("@liteutils/web/RecipeRun", {
  args: {
    steps: Schema.Array(RecipeStep),
    text: Schema.String,
    stepIndex: Schema.optional(Schema.Finite),
    ids: Schema.optional(Schema.Array(Schema.String)),
  },
  success: RecipeResult,
}) {
  static readonly layer = RecipeRun.toLayer(
    Effect.gen(function* () {
      const executor = yield* ToolExecutor
      // The browser runtime provides the workspace and job pool. Keeping both
      // optional lets the static/SSR layer host the same command without a
      // browser store or workers.
      const workspace = yield* Effect.serviceOption(FileWorkspace)
      const pool = yield* Effect.serviceOption(JobPool)
      const jobs = Option.isSome(pool) ? { pool: pool.value } : undefined
      return ({ steps, text, stepIndex, ids }) =>
        Effect.gen(function* () {
          if (stepIndex !== undefined) {
            if (!Number.isInteger(stepIndex) || stepIndex < 0 || stepIndex >= steps.length) {
              return {
                text,
                logs: [
                  {
                    toolName: "Recipe",
                    status: "failed" as const,
                    detail: `Step ${stepIndex + 1} is outside this recipe.`,
                  },
                ],
                artifacts: [],
              }
            }
            const step = steps[stepIndex]
            if (step === undefined) {
              return {
                text,
                logs: [
                  {
                    toolName: "Recipe",
                    status: "failed" as const,
                    detail: `Step ${stepIndex + 1} is outside this recipe.`,
                  },
                ],
                artifacts: [],
              }
            }
            const outcome = yield* runSingleStep(
              executor,
              Option.getOrUndefined(workspace),
              step,
              text,
              ids,
              jobs,
            )
            return outcome.ok
              ? {
                  text: outcome.text,
                  logs: [
                    {
                      toolName: outcome.name,
                      status: "done" as const,
                      detail: doneDetail(stepIndex, outcome),
                    },
                  ],
                  artifacts: [...outcome.artifacts],
                }
              : {
                  text: outcome.text,
                  logs: [
                    {
                      toolName: outcome.name,
                      status: "failed" as const,
                      detail: failedDetail(stepIndex, outcome),
                    },
                  ],
                  artifacts: [],
                }
          }
          return yield* runChain(executor, steps, text, jobs)
        })
    }),
  )
}
