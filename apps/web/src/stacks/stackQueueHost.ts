import { Cause, Effect, Layer } from "effect"
import { createEffectActor } from "@xstate/effect"
import { StepRunner } from "@liteutils/flow"
import { getTool } from "@liteutils/tools-catalog"
import { ToolExecutor } from "@liteutils/services"
import type { StackLookup } from "@liteutils/machines"
import { makeStepRunner } from "../flow/stepRunner.ts"
import { JobPool } from "../workers/JobPool.ts"

const MB = 1024 * 1024

const deviceMemoryGb = (): number => {
  if (typeof navigator === "undefined") return 4
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- deviceMemory is not in the DOM lib
  const memory = (navigator as Navigator & { readonly deviceMemory?: number }).deviceMemory
  return typeof memory === "number" && memory > 0 ? memory : 4
}

/** CONTRACTS §11.7: at most 512 MB, otherwise 128 MB per GB of device memory. */
export const stackMemoryLimit = (): number =>
  Math.min(512 * MB, Math.max(128 * MB, Math.floor(deviceMemoryGb() * 128 * MB)))

/** One slot stays for the page; with a single slot the stack waits behind it. */
export const backgroundConcurrency = (poolSize: number): number =>
  poolSize <= 1 ? 1 : Math.min(3, poolSize - 1)

const lookup: StackLookup = (slug) => getTool(slug)

let started = false

/**
 * One long-lived stack queue for the document. The machine and store load in
 * their own chunk, so the entry bundle stays within budget, and the layer is
 * built beside `WebLive` so the queue shares the same worker pool as the page.
 */
export const StackQueueHost = Layer.effectDiscard(
  Effect.gen(function* () {
    if (started) return
    const pool = yield* JobPool
    const executor = yield* ToolExecutor
    const [machines, storeModule] = yield* Effect.promise(() =>
      Promise.all([import("@liteutils/machines"), import("./stackStore.ts")]),
    )
    const store = storeModule.makeStackStore()
    const runner = makeStepRunner(executor, { pool, lane: "background" })
    started = true
    yield* createEffectActor(machines.stackQueueMachine, {
      input: {
        concurrency: backgroundConcurrency(pool.size),
        memoryLimitBytes: stackMemoryLimit(),
        retentionMs: machines.STACK_RETENTION_MS,
        lookup,
      },
    }).pipe(
      Effect.provideService(machines.StackStore, store),
      Effect.provideService(StepRunner, runner),
    )
  }).pipe(
    // The queue is a background service: a failed chunk or actor must never
    // stop the app from hydrating.
    Effect.catchCause((cause) =>
      Effect.sync(() => {
        console.warn("[liteutils] stack queue did not start", Cause.pretty(cause))
      }),
    ),
  ),
)
