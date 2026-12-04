import { Context, Effect, Layer } from "effect"
import { WasmLoadError, WorkerCrashedError, WorkerTimeoutError } from "@liteutils/domain"

export interface WorkerHandle {
  readonly engineId: string
  readonly dispatch: (
    message: unknown,
  ) => Effect.Effect<unknown, WorkerCrashedError | WorkerTimeoutError>
  readonly terminate: Effect.Effect<void>
}

export interface WorkerPoolApi {
  readonly acquire: (
    engineId: string,
  ) => Effect.Effect<WorkerHandle, WasmLoadError | WorkerTimeoutError | WorkerCrashedError>
  readonly terminate: (engineId: string) => Effect.Effect<void>
  readonly activeCount: Effect.Effect<number>
}

export class WorkerPool extends Context.Service<WorkerPool, WorkerPoolApi>()(
  "@liteutils/WorkerPool",
) {}

export type WorkerFactory = () => Worker

const makeHandle = (engineId: string, worker: Worker): WorkerHandle => ({
  engineId,
  dispatch: (message) =>
    Effect.callback<unknown, WorkerCrashedError>((resume, signal) => {
      const onMessage = (event: MessageEvent) => {
        cleanup()
        resume(Effect.succeed(event.data))
      }
      const onError = (event: ErrorEvent) => {
        cleanup()
        resume(
          Effect.fail(
            new WorkerCrashedError({
              engineId,
              reason: event.message || "Worker error",
            }),
          ),
        )
      }
      const cleanup = () => {
        worker.removeEventListener("message", onMessage)
        worker.removeEventListener("error", onError)
      }
      worker.addEventListener("message", onMessage)
      worker.addEventListener("error", onError)
      signal.addEventListener("abort", cleanup, { once: true })
      worker.postMessage(message)
    }),
  terminate: Effect.sync(() => worker.terminate()),
})

/**
 * Engine packages register their worker constructors here. An unregistered
 * engine fails with a typed error instead of silently allocating a worker.
 */
export const layer = (
  factories: Readonly<Record<string, WorkerFactory>>,
): Layer.Layer<WorkerPool> =>
  Layer.effect(
    WorkerPool,
    Effect.sync(() => {
      const active = new Map<string, Worker>()

      return WorkerPool.of({
        acquire: (engineId) => {
          const existing = active.get(engineId)
          if (existing !== undefined) {
            return Effect.succeed(makeHandle(engineId, existing))
          }
          const factory = factories[engineId]
          if (factory === undefined) {
            return Effect.fail(
              new WasmLoadError({
                engineId,
                reason: "No worker factory is registered for this engine.",
              }),
            )
          }
          return Effect.sync(() => {
            const worker = factory()
            active.set(engineId, worker)
            return makeHandle(engineId, worker)
          })
        },
        terminate: (engineId) =>
          Effect.sync(() => {
            const worker = active.get(engineId)
            active.delete(engineId)
            worker?.terminate()
          }),
        activeCount: Effect.sync(() => active.size),
      })
    }),
  )

export const staticLayer: Layer.Layer<WorkerPool> = Layer.succeed(WorkerPool, {
  acquire: (engineId) =>
    Effect.fail(
      new WasmLoadError({
        engineId,
        reason: "Workers are unavailable during static prerendering.",
      }),
    ),
  terminate: () => Effect.void,
  activeCount: Effect.succeed(0),
})

/**
 * The catalog's local implementations run in the page, not a worker. The
 * pipeline still acquires a handle so the lifecycle is identical; dispatch is
 * a typed failure because nothing should call it.
 */
export const noopLayer: Layer.Layer<WorkerPool> = Layer.succeed(WorkerPool, {
  acquire: (engineId) =>
    Effect.succeed({
      engineId,
      dispatch: () =>
        Effect.fail(new WorkerCrashedError({ engineId, reason: "No worker is used by this engine." })),
      terminate: Effect.void,
    }),
  terminate: () => Effect.void,
  activeCount: Effect.succeed(0),
})
