import { Effect, PubSub, Schema, Stream } from "effect"

/**
 * The one live run in this tab publishes step starts, progress, results and
 * failures here. The run command and its page are loaded together, so a
 * module-level bus is enough; it never travels between tabs or survives a
 * reload, matching the one-run page.
 */
export const RecipeRunLiveEvent = Schema.Struct({
  type: Schema.Literals(["started", "progress", "done", "failed", "flow-done"]),
  stepId: Schema.String,
  pct: Schema.Finite,
  stage: Schema.String,
  message: Schema.String,
})
export type RecipeRunLiveEvent = typeof RecipeRunLiveEvent.Type

const bus = Effect.runSync(PubSub.unbounded<RecipeRunLiveEvent>())

export const recipeRunEvents: Stream.Stream<RecipeRunLiveEvent> = Stream.fromPubSub(bus)

export const publishRecipeRunEvent = (event: RecipeRunLiveEvent): Effect.Effect<boolean> =>
  PubSub.publish(bus, event)
