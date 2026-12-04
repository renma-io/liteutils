import { Context, Layer, Stream } from "effect"
import type { ToolError, ToolRunInput, ToolStreamEvent } from "@liteutils/domain"

export type ToolHandler = (input: ToolRunInput) => Stream.Stream<ToolStreamEvent, ToolError>

export interface ToolExecutorApi {
  readonly run: (input: ToolRunInput) => Stream.Stream<ToolStreamEvent, ToolError>
}

export class ToolExecutor extends Context.Service<ToolExecutor, ToolExecutorApi>()(
  "@liteutils/ToolExecutor",
) {}

/**
 * The app composes this once: native tools route to pure functions, while
 * pdf/image/media route to worker-backed adapters. The machine only sees the
 * stream, so cancellation and progress are identical for every engine.
 */
export const layer = (resolve: ToolHandler): Layer.Layer<ToolExecutor> =>
  Layer.succeed(ToolExecutor, {
    run: (input) => resolve(input),
  })
