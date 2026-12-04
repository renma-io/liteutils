// oxlint-disable effecttsgo/strict-effect-provide -- each test is an application entry point
import { assert, describe, it } from "@effect/vitest"
import { Effect, Layer, Stream } from "effect"
import { TestClock } from "effect/testing"
import { createEffectActor, send, waitFor } from "@xstate/effect"
import { WasmLoader, WorkerPool } from "@liteutils/services"
import { workerSlotMachine } from "../src/workerSlotMachine.ts"

const services = Layer.mergeAll(
  Layer.succeed(WasmLoader, {
    load: () => Stream.make(0.25, 0.75, 1),
    terminate: () => Effect.void,
  }),
  Layer.succeed(WorkerPool, {
    acquire: () => Effect.die("the test never acquires a handle"),
    terminate: () => Effect.void,
    activeCount: Effect.succeed(0),
  }),
)

describe("workerSlotMachine", () => {
  it.effect("evicts an idle worker when the TestClock passes idleTtl", () =>
    Effect.gen(function* () {
      const actor = yield* createEffectActor(workerSlotMachine, {
        input: { engineId: "pdf", idleTtlMs: 60_000 },
      })

      yield* send(actor, { type: "LOAD" })
      const ready = yield* waitFor(actor, (state) => state.matches("ready"))
      assert.ok(ready.context.progress >= 75)

      yield* TestClock.adjust("61 seconds")
      const evicted = yield* waitFor(actor, (state) => state.matches("cold"), {
        timeout: "5 seconds",
      })
      assert.strictEqual(evicted.context.error, null)
    }).pipe(Effect.provide(services), Effect.scoped),
  )
})
