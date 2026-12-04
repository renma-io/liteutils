import { Context, Effect, Layer, Stream } from "effect"
import { WasmLoadError } from "@liteutils/domain"

export interface WasmLoaderApi {
  /** A stream of 0..1 progress values. The stream ending means the engine is ready. */
  readonly load: (engineId: string) => Stream.Stream<number, WasmLoadError>
  readonly terminate: (engineId: string) => Effect.Effect<void>
}

export class WasmLoader extends Context.Service<WasmLoader, WasmLoaderApi>()(
  "@liteutils/WasmLoader",
) {}

export const staticLayer: Layer.Layer<WasmLoader> = Layer.succeed(WasmLoader, {
  load: (engineId) =>
    Stream.fail(
      new WasmLoadError({
        engineId,
        reason: "WASM is unavailable during static prerendering.",
      }),
    ),
  terminate: () => Effect.void,
})

/**
 * Browser tools in this build run on the main thread, so there is no WASM
 * payload to stream. The pipeline still gets the same success contract.
 */
export const readyLayer: Layer.Layer<WasmLoader> = Layer.succeed(WasmLoader, {
  load: () => Stream.make(1),
  terminate: () => Effect.void,
})
