import { Command } from "effect/ui"
import { Cause, Effect, Option, Schema } from "effect"
import {
  DEFAULT_OUTPUT,
  decodeShare,
  encodeShare,
  legacyRecipeToRecipe,
  normalizeRecipe,
  RecipeSchema,
  type Recipe,
} from "@liteutils/flow"
import { FileWorkspace, ToolExecutor, type ToolExecutorApi } from "@liteutils/services"
import { getTool } from "@liteutils/tools-catalog"
import { JobPool } from "../workers/JobPool.ts"
import type { JobStepOptions } from "../flow/stepRunner.ts"
import { recipeCatalog, privateFieldsFor, secretFieldsFor } from "../flow/catalog.ts"
import { ensureEditorRecipe } from "../flow/editor.ts"
import { firstFailure, flowInputFor, planRecipe, resultText, runPlan } from "../flow/legacy.ts"
import { fileItem, textItem, type Item } from "@liteutils/flow"
import { readRecipesV2, writeRecipesV2 } from "../recipeStore.ts"

export const EditorRunStep = Schema.Struct({
  stepId: Schema.String,
  status: Schema.Literals(["done", "failed"]),
  message: Schema.String,
  result: Schema.optional(Schema.Unknown),
})
export type EditorRunStep = typeof EditorRunStep.Type

export const EditorRunResult = Schema.Struct({
  ok: Schema.Boolean,
  text: Schema.String,
  steps: Schema.Array(EditorRunStep),
})
export type EditorRunResult = typeof EditorRunResult.Type

export const RecipeEditorArgs = {
  recipe: Schema.Unknown,
  text: Schema.String,
  ids: Schema.Array(Schema.String),
  through: Schema.optional(Schema.String),
}

const isV2Recipe = (value: unknown): value is Recipe =>
  typeof value === "object" && value !== null && "schema" in value && value.schema === 2

const asRecipe = (value: unknown): Recipe => {
  try {
    return Schema.decodeUnknownSync(RecipeSchema)(value)
  } catch {
    throw new Error("The editor passed an invalid recipe.")
  }
}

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

const run = (
  executor: ToolExecutorApi,
  jobs: JobStepOptions | undefined,
  recipe: Recipe,
  text: string,
  files: ReadonlyArray<File>,
  through: string | undefined,
): Effect.Effect<EditorRunResult> =>
  Effect.gen(function* () {
    const index =
      through === undefined
        ? recipe.steps.length - 1
        : recipe.steps.findIndex((step) => step.id === through)
    const steps = recipe.steps.slice(0, index < 0 ? recipe.steps.length : index + 1)
    const prefix: Recipe = { ...recipe, steps }
    const input = flowInputFor(
      prefix.steps,
      text,
      files.map((file) => file.name),
    )
    if (input.type === "files" && files.length === 0) {
      return {
        ok: false,
        text,
        steps: [
          {
            stepId: prefix.steps[0]?.id ?? "",
            status: "failed" as const,
            message: "This recipe starts from files. Stage at least one file first.",
          },
        ],
      }
    }
    const flowPlan = planRecipe(prefix, input)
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
    const events = yield* runPlan(
      executor,
      flowPlan,
      prefix,
      itemsFor(input, text, files),
      text,
      jobs,
    )
    const done: Array<EditorRunStep> = []
    let output = text
    for (const event of events) {
      if (event.type === "StepDone") {
        output = resultText(event.result)
        done.push({
          stepId: event.stepId,
          status: "done",
          message: "",
          result: event.result,
        })
      } else if (event.type === "StepFailed") {
        done.push({
          stepId: event.stepId,
          status: "failed",
          message: event.message,
        })
      }
    }
    const failure = firstFailure(events)
    return { ok: failure === undefined, text: output, steps: done }
  })

export class RecipeEditorRun extends Command.Service<RecipeEditorRun>()(
  "@liteutils/web/RecipeEditorRun",
  {
    args: RecipeEditorArgs,
    success: EditorRunResult,
  },
) {
  static readonly layer = RecipeEditorRun.toLayer(
    Effect.gen(function* () {
      const executor = yield* ToolExecutor
      const workspace = yield* Effect.serviceOption(FileWorkspace)
      const pool = yield* Effect.serviceOption(JobPool)
      const jobs: JobStepOptions | undefined = Option.isSome(pool)
        ? { pool: pool.value }
        : undefined
      return ({ recipe, text, ids, through }) =>
        Effect.gen(function* () {
          const parse = asRecipe(recipe)
          const files =
            ids.length === 0 || Option.isNone(workspace)
              ? []
              : yield* workspace.value.resolveFiles([...ids])
          return yield* run(executor, jobs, parse, text, files, through)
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

/** Normalize a v1/v2/shared recipe and warm the editor's field cache. */
export const loadEditorRecipe = async (
  id: string,
  hash: string,
): Promise<{ recipe: Recipe; missing: boolean; shared: boolean; stored: boolean }> => {
  const shared = hash.trim().length === 0 ? null : decodeShare(hash)
  if (shared !== null) {
    const base: Recipe = isV2Recipe(shared.recipe)
      ? shared.recipe
      : legacyRecipeToRecipe(shared.recipe, getTool)
    const recipe = await normalizeRecipe(
      { ...base, origin: "shared", id: crypto.randomUUID() },
      recipeCatalog,
    )
    await ensureEditorRecipe(recipe)
    return { recipe, missing: false, shared: true, stored: false }
  }
  if (id.length === 0) {
    const now = Date.now()
    const recipe: Recipe = {
      schema: 2,
      id: crypto.randomUUID(),
      name: "Untitled recipe",
      steps: [],
      output: { ...DEFAULT_OUTPUT },
      origin: "user",
      createdAt: now,
      updatedAt: now,
    }
    return { recipe, missing: false, shared: false, stored: false }
  }
  const found = readRecipesV2().find((recipe) => recipe.id === id)
  if (found === undefined) {
    const now = Date.now()
    return {
      recipe: {
        schema: 2,
        id,
        name: "Untitled recipe",
        steps: [],
        output: { ...DEFAULT_OUTPUT },
        origin: "user",
        createdAt: now,
        updatedAt: now,
      },
      missing: true,
      shared: false,
      stored: false,
    }
  }
  const recipe = await normalizeRecipe(found, recipeCatalog)
  await ensureEditorRecipe(recipe)
  return { recipe, missing: false, shared: false, stored: true }
}

export const saveEditorRecipe = (recipe: Recipe): Recipe => {
  const now = Date.now()
  const name = recipe.name.trim().length === 0 ? "Untitled recipe" : recipe.name.trim()
  const saved: Recipe = {
    ...recipe,
    name,
    origin: "user",
    createdAt: recipe.createdAt === 0 ? now : recipe.createdAt,
    updatedAt: now,
  }
  const existing = readRecipesV2().filter((candidate) => candidate.id !== saved.id)
  writeRecipesV2([...existing, saved])
  return saved
}

export const shareEditorRecipe = async (recipe: Recipe, includeText: boolean): Promise<string> => {
  const privateByStep = new Map<string, ReadonlyArray<string>>()
  const secretByStep = new Map<string, ReadonlyArray<string>>()
  await Promise.all(
    recipe.steps.map(async (step) => {
      privateByStep.set(step.id, await privateFieldsFor(step))
      secretByStep.set(step.id, await secretFieldsFor(step))
    }),
  )
  const payload = encodeShare(recipe, {
    includeTextValues: includeText,
    privateFields: (step) => privateByStep.get(step.id) ?? [],
    secretFields: (step) => secretByStep.get(step.id) ?? [],
  })
  const origin = typeof window === "undefined" ? "" : window.location.origin
  return `${origin}/recipes/new#recipe=${payload}`
}
