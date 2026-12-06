// oxlint-disable effecttsgo/strict-effect-provide -- each test is an application entry point
import { assert, describe, it } from "@effect/vitest"
import { Effect, Layer, Stream } from "effect"
import { createEffectActor, send, waitFor } from "@xstate/effect"
import { FileWorkspace, ToolExecutor, WasmLoader, WorkerPool } from "@liteutils/services"
import { toolPipelineMachine } from "../src/toolPipelineMachine.ts"

const artifact = {
  id: "out-1",
  name: "formatted.json",
  mime: "application/json",
  size: 20,
  createdAt: 0,
}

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
        { type: "PROGRESS" as const, pct: 55, stage: "Formatting" },
        {
          type: "OUTPUTS" as const,
          outputs: [artifact],
          text: "ok",
          result: { blocks: [], primaryText: "ok" },
        },
      ),
  }),
)

describe("toolPipelineMachine", () => {
  it.effect("runs a native tool and projects progress + outputs into context", () =>
    Effect.gen(function* () {
      const actor = yield* createEffectActor(toolPipelineMachine, {
        input: {
          toolSlug: "json-format",
          engineId: "native",
          timeoutMs: 5_000,
        },
      })

      yield* send(actor, { type: "RUN", inputIds: [], options: {} })
      const snapshot = yield* waitFor(actor, (state) => state.matches("completed"), {
        timeout: "5 seconds",
      })

      assert.strictEqual(snapshot.context.progress, 100)
      assert.strictEqual(snapshot.context.outputs[0]?.name, "formatted.json")
      assert.deepStrictEqual(snapshot.context.result, { blocks: [], primaryText: "ok" })
      assert.strictEqual(snapshot.context.error, null)
    }).pipe(Effect.provide(services), Effect.scoped),
  )

  it.effect("re-running from completed adopts the new run inputs", () =>
    Effect.gen(function* () {
      const actor = yield* createEffectActor(toolPipelineMachine, {
        input: {
          toolSlug: "json-format",
          engineId: "native",
          timeoutMs: 5_000,
        },
      })

      yield* send(actor, { type: "RUN", inputIds: ["first"], options: { text: "one" } })
      yield* waitFor(
        actor,
        (state) => state.matches("completed") && state.context.inputIds[0] === "first",
        { timeout: "5 seconds" },
      )

      yield* send(actor, { type: "RUN", inputIds: ["second"], options: { text: "two" } })
      const snapshot = yield* waitFor(
        actor,
        (state) => state.matches("completed") && state.context.inputIds[0] === "second",
        { timeout: "5 seconds" },
      )

      assert.strictEqual(snapshot.context.options["text"], "two")
      assert.strictEqual(snapshot.context.progress, 100)
    }).pipe(Effect.provide(services), Effect.scoped),
  )

  it.effect("cancelling processing interrupts the executor stream", () =>
    Effect.gen(function* () {
      let interrupted = false
      const actor = yield* createEffectActor(toolPipelineMachine, {
        input: {
          toolSlug: "video-trim",
          engineId: "native",
          timeoutMs: 30_000,
        },
      }).pipe(
        Effect.provideService(ToolExecutor, {
          run: () =>
            Stream.make({ type: "PROGRESS" as const, pct: 10, stage: "Decoding" }).pipe(
              Stream.concat(Stream.never),
              Stream.onExit(() =>
                Effect.sync(() => {
                  interrupted = true
                }),
              ),
            ),
        }),
      )

      yield* send(actor, { type: "RUN", inputIds: [], options: {} })
      yield* waitFor(actor, (state) => state.matches("processing"), {
        timeout: "5 seconds",
      })
      yield* send(actor, { type: "CANCEL" })
      yield* waitFor(actor, (state) => state.matches("cancelled"), {
        timeout: "5 seconds",
      })
      assert.isTrue(interrupted)
    }).pipe(Effect.provide(services), Effect.scoped),
  )
})
