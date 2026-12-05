import { Command } from "effect/ui"
import { Cause, Effect, Option, Schema, Stream } from "effect"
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
  Recipe,
  RecipeStep,
  deleteRecipe,
  listRecipes,
  outputFileFor,
  saveRecipe,
} from "../recipeStore.ts"
import { applyTransform, transformLabel } from "../recipeTransforms.ts"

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

const runStep = (
  workspace: FileWorkspaceApi | undefined,
  executor: ToolExecutorApi,
  step: RecipeStep,
  index: number,
  text: string,
  ids: ReadonlyArray<string> | undefined,
): Effect.Effect<StepOutcome> => {
  const name = stepName(step)
  return Effect.gen(function* () {
    if (step.kind === "output") {
      const artifact = artifactOf(outputFileFor(step, text))
      return { ok: true, name, text, artifacts: [artifact], message: "" }
    }
    if (step.kind === "transform") {
      return {
        ok: true,
        name,
        text: applyTransform(step.options, text),
        artifacts: [],
        message: "",
      }
    }
    const tool = getTool(step.toolSlug)
    if (tool === undefined) {
      return {
        ok: false,
        name,
        text,
        artifacts: [],
        message: `Unknown tool “${step.toolSlug}”. Pick another tool for step ${index + 1}.`,
      }
    }
    if (ids !== undefined && ids.length > 0 && workspace === undefined) {
      return {
        ok: false,
        name,
        text,
        artifacts: [],
        message: "The file workspace is unavailable, so the staged file could not be read.",
      }
    }
    const files =
      workspace === undefined || ids === undefined || ids.length === 0
        ? []
        : yield* workspace.resolveFiles(ids)
    const events = yield* executor
      .run({
        toolSlug: step.toolSlug,
        engineId: tool.engineId,
        files,
        text,
        options: { text, ...step.options },
      })
      .pipe(Stream.runCollect)
    let output = ""
    let artifacts: ReadonlyArray<FileArtifact> = []
    for (const event of events) {
      if (event.type !== "OUTPUTS") continue
      output = event.text
      artifacts = event.outputs
    }
    return { ok: true, name, text: output, artifacts, message: "" }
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

const doneDetail = (index: number, outcome: StepOutcome): string => {
  const files = outcome.artifacts.length
  if (files > 0) {
    return `Step ${index + 1} produced ${files} file${files === 1 ? "" : "s"}.`
  }
  return `Step ${index + 1} produced ${outcome.text.length.toLocaleString()} characters for the next step.`
}

const failedDetail = (index: number, outcome: StepOutcome): string =>
  `Step ${index + 1} (${outcome.name}) failed. ${outcome.message}`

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
      // The browser runtime provides the workspace. Keeping it optional lets
      // the static/SSR layer host the same command without a browser store.
      const workspace = yield* Effect.serviceOption(FileWorkspace)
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
            const outcome = yield* runStep(
              Option.getOrUndefined(workspace),
              executor,
              step,
              stepIndex,
              text,
              ids,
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

          // Whole-chain mode stays text-only for compatibility with older
          // callers. The recipe page runs one step at a time instead.
          let current = text
          const logs: Array<RecipeLog> = []
          let artifacts: ReadonlyArray<FileArtifact> = []
          for (const [index, step] of steps.entries()) {
            const outcome = yield* runStep(
              Option.getOrUndefined(workspace),
              executor,
              step,
              index,
              current,
              undefined,
            )
            if (!outcome.ok) {
              logs.push({
                toolName: outcome.name,
                status: "failed",
                detail: failedDetail(index, outcome),
              })
              break
            }
            current = outcome.text
            if (outcome.artifacts.length > 0) artifacts = outcome.artifacts
            logs.push({
              toolName: outcome.name,
              status: "done",
              detail: `${outcome.text.length.toLocaleString()} characters handed to the next step`,
            })
          }
          return { text: current, logs, artifacts: [...artifacts] }
        })
    }),
  )
}
