import { Command } from "effect/ui"
import { Cause, Effect, Schema, Stream } from "effect"
import { getTool } from "@liteutils/tools-catalog"
import { ToolExecutor } from "@liteutils/services"
import { Recipe, RecipeStep, deleteRecipe, listRecipes, saveRecipe } from "../recipeStore.ts"

const RecipeLog = Schema.Struct({
  toolName: Schema.String,
  status: Schema.Literals(["done", "failed"]),
  detail: Schema.String,
})
export type RecipeLog = typeof RecipeLog.Type

const RecipeResult = Schema.Struct({
  text: Schema.String,
  logs: Schema.Array(RecipeLog),
})
export type RecipeResult = typeof RecipeResult.Type

export class RecipeList extends Command.Service<RecipeList>()("@liteutils/web/RecipeList", {
  args: {},
  success: Schema.Array(Recipe),
}) {
  static readonly layer = RecipeList.toLayer(
    Effect.succeed(() => Effect.sync(() => listRecipes())),
  )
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
  },
  success: RecipeResult,
}) {
  static readonly layer = RecipeRun.toLayer(
    Effect.gen(function* () {
      const executor = yield* ToolExecutor
      return ({ steps, text }) =>
        Effect.gen(function* () {
          let current = text
          const logs: Array<RecipeLog> = []
          for (const step of steps) {
            const tool = getTool(step.toolSlug)
            const name = tool?.name ?? step.toolSlug
            const outcome = yield* Effect.gen(function* () {
              const events = yield* executor
                .run({
                  toolSlug: step.toolSlug,
                  engineId: tool?.engineId ?? "native",
                  files: [],
                  text: current,
                  options: { text: current, ...step.options },
                })
                .pipe(Stream.runCollect)
              let output = ""
              for (const event of events) {
                if (event.type === "OUTPUTS") output = event.text
              }
              return output
            }).pipe(
              Effect.map((output) => ({ ok: true as const, output })),
              Effect.catchCause((cause) =>
                Effect.succeed({
                  ok: false as const,
                  output: Cause.pretty(cause).split("\n")[0] ?? "The step failed.",
                }),
              ),
            )
            if (outcome.ok) {
              current = outcome.output
              logs.push({
                toolName: name,
                status: "done",
                detail: `${outcome.output.length.toLocaleString()} characters handed to the next step`,
              })
            } else {
              logs.push({ toolName: name, status: "failed", detail: outcome.output })
              break
            }
          }
          return { text: current, logs }
        })
    }),
  )
}
