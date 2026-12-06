// oxlint-disable effecttsgo/strict-effect-provide -- each test is an application entry point
import { assert, describe, it } from "@effect/vitest"
import { Context, Effect, Layer, Stream } from "effect"
import { waitFor } from "@xstate/effect"
import { FileWorkspace, ToolExecutor, WasmLoader, WorkerPool } from "@liteutils/services"
import { ToolPipeline, ToolPipelineDispatch } from "./layers/ToolPipelineActor.ts"

const services = Layer.mergeAll(
  Layer.succeed(FileWorkspace, {
    addFiles: () => Effect.succeed([]),
    resolveFiles: () => Effect.succeed([]),
    registerOutputs: () => Effect.succeed([]),
    evictOldest: () => Effect.succeed(0),
    usageBytes: Effect.succeed(0),
    clear: Effect.void,
  }),
  Layer.succeed(WasmLoader, {
    load: () => Stream.make(1),
    terminate: () => Effect.void,
  }),
  Layer.succeed(WorkerPool, {
    acquire: () => Effect.die("native tools must not acquire a worker"),
    terminate: () => Effect.void,
    activeCount: Effect.succeed(0),
  }),
  Layer.succeed(ToolExecutor, {
    run: () =>
      Stream.make(
        { type: "PROGRESS" as const, pct: 100, stage: "Formatted" },
        { type: "OUTPUTS" as const, outputs: [], text: "", result: null },
      ),
  }),
)

describe("ToolPipelineDispatch", () => {
  it.effect("sends the command to the actor hosted by its own layer", () =>
    Effect.gen(function* () {
      const context = yield* Layer.build(
        ToolPipelineDispatch.layer({
          toolSlug: "json-format",
          engineId: "native",
          timeoutMs: 5_000,
        }).pipe(Layer.provide(services)),
      )

      const actor = Context.get(context, ToolPipeline)
      const dispatch = Context.get(context, ToolPipelineDispatch)
      const command = ToolPipelineDispatch.make({
        event: { type: "RUN", inputIds: [], options: {} },
      })

      assert.strictEqual(command._tag, "Effect")
      if (command.effect === undefined) {
        return yield* Effect.die("the RUN command was not issued as an Effect")
      }

      yield* Effect.provideService(command.effect, ToolPipelineDispatch, dispatch)

      const snapshot = yield* waitFor(actor, (state) => state.matches("completed"), {
        timeout: "5 seconds",
      })
      assert.strictEqual(snapshot.context.progress, 100)
      assert.strictEqual(snapshot.context.stage, "Formatted")
    }).pipe(Effect.scoped),
  )
})
