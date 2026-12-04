import { Context, Effect, Layer } from "effect"

export interface ToolMatcherApi {
  readonly suggest: (mimes: ReadonlyArray<string>) => Effect.Effect<ReadonlyArray<string>>
}

export class ToolMatcher extends Context.Service<ToolMatcher, ToolMatcherApi>()(
  "@liteutils/ToolMatcher",
) {}

export const layer = (
  suggest: (mimes: ReadonlyArray<string>) => Effect.Effect<ReadonlyArray<string>>,
): Layer.Layer<ToolMatcher> => Layer.succeed(ToolMatcher, { suggest })

export const staticLayer: Layer.Layer<ToolMatcher> = Layer.succeed(ToolMatcher, {
  suggest: () => Effect.succeed([]),
})
