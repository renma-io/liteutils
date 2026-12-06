import { Cause, Effect, Layer, Stream } from "effect"
import { createEffectActor, snapshots, type EffectActor } from "@xstate/effect"
import { StepFailure, StepRunner, type StepRunnerApi } from "@liteutils/flow"
import { getTool } from "@liteutils/tools-catalog"
import { ToolExecutor } from "@liteutils/services"
import type { StackLookup } from "@liteutils/machines"
import { makeStepRunner } from "../flow/stepRunner.ts"
import { JobPool } from "../workers/JobPool.ts"
import { StackRuntime, type StackRuntimeApi } from "./stackRuntime.ts"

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

const runtimeInput = (concurrency: number, retentionMs: number) => ({
  concurrency,
  memoryLimitBytes: stackMemoryLimit(),
  retentionMs,
  lookup,
})

const TITLE_PREFIX = /^\(\d+\/\d+\)\s*/
const runningPrefix = (snapshot: {
  readonly context: {
    readonly stacks: ReadonlyArray<{
      readonly items: ReadonlyArray<{ readonly status: string }>
    }>
  }
}): string | null => {
  let total = 0
  let finished = 0
  let running = false
  for (const stack of snapshot.context.stacks) {
    for (const item of stack.items) {
      total += 1
      if (
        item.status === "done" ||
        item.status === "failed" ||
        item.status === "interrupted" ||
        item.status === "skipped" ||
        item.status === "cancelled"
      ) {
        finished += 1
      }
      if (item.status === "running") running = true
    }
  }
  return running ? `(${finished}/${total})` : null
}

/**
 * Document-level duties that belong to the queue rather than a page: the
 * running prefix on the title and the beforeunload warning (UI_SPEC §8.1,
 * CONTRACTS §11.7). They are installed once with the live actor and removed
 * with its scope.
 */
const watchDocument = (actor: EffectActor<typeof import("@liteutils/machines").stackQueueMachine>) =>
  Effect.gen(function* () {
    if (typeof document === "undefined" || typeof window === "undefined") return
    let latest = actor.getSnapshot()
    let prefix: string | null = runningPrefix(latest)
    const applyTitle = (): void => {
      const base = document.title.replace(TITLE_PREFIX, "")
      const next = prefix === null ? base : `${prefix} ${base}`
      if (document.title !== next) document.title = next
    }
    const observer = new MutationObserver(applyTitle)
    observer.observe(document.head, { childList: true, subtree: true, characterData: true })
    const beforeUnload = (event: BeforeUnloadEvent): void => {
      const running = latest.context.stacks.some(
        (stack) => stack.status === "running" || stack.status === "paused",
      )
      if (!running) return
      event.preventDefault()
      event.returnValue = ""
    }
    window.addEventListener("beforeunload", beforeUnload)
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        observer.disconnect()
        window.removeEventListener("beforeunload", beforeUnload)
      }),
    )
    yield* snapshots(actor).pipe(
      Stream.runForEach((snapshot) =>
        Effect.sync(() => {
          latest = snapshot
          prefix = runningPrefix(snapshot)
          applyTitle()
        }),
      ),
    )
  })

const loadModules = () =>
  Effect.promise(() =>
    Promise.all([import("@liteutils/machines"), import("./stackStore.ts")]),
  )

/**
 * One long-lived stack queue for the document. The machine and store load in
 * their own chunk, so the entry bundle stays within budget, and the layer is
 * built beside `WebLive` so the queue shares the same worker pool as the page.
 */
export const StackQueueHost = Layer.effect(
  StackRuntime,
  Effect.gen(function* () {
    const pool = yield* JobPool
    const executor = yield* ToolExecutor
    const [machines, storeModule] = yield* loadModules()
    const store = storeModule.makeStackStore()
    const runner = makeStepRunner(executor, { pool, lane: "background" })
    const actor = yield* createEffectActor(machines.stackQueueMachine, {
      input: runtimeInput(backgroundConcurrency(pool.size), machines.STACK_RETENTION_MS),
    }).pipe(
      Effect.provideService(machines.StackStore, store),
      Effect.provideService(StepRunner, runner),
    )
    yield* Effect.forkScoped(watchDocument(actor))
    return { actor, store } satisfies StackRuntimeApi
  }),
).pipe(
  // The queue is a background service: a failed chunk or actor must never
  // stop the app from hydrating. A memory-only runtime still renders the tray
  // and inbox, and hides no page behind an unavailable IndexedDB.
  Layer.catchCause((cause) =>
    Layer.effectDiscard(
      Effect.sync(() =>
        console.warn("[liteutils] stack queue did not start", Cause.pretty(cause)),
      ),
    ).pipe(Layer.provideMerge(StackRuntimeStatic)),
  ),
)

const staticRunner: StepRunnerApi = {
  run: () => Effect.fail(new StepFailure({ message: "Stacks do not run during prerender." })),
}

/**
 * A memory-only runtime for SSR and story tests. It starts the real queue so
 * the tray and inbox can render their empty states, but its store is empty and
 * its runner fails before touching a browser API.
 */
export const StackRuntimeStatic = Layer.effect(
  StackRuntime,
  Effect.gen(function* () {
    const [machines, storeModule] = yield* loadModules()
    const store = storeModule.makeStackStore({ indexedDb: null })
    const actor = yield* createEffectActor(machines.stackQueueMachine, {
      input: runtimeInput(1, machines.STACK_RETENTION_MS),
    }).pipe(
      Effect.provideService(machines.StackStore, store),
      Effect.provideService(StepRunner, staticRunner),
    )
    return { actor, store } satisfies StackRuntimeApi
  }),
)
