import { Context, Effect, Layer, Stream } from "effect"
import { createEffectActor, send, snapshots, waitFor } from "@xstate/effect"
import type { SnapshotFrom } from "xstate"
import {
  CancelledError,
  ToolError,
  ToolExecutionError,
  WorkerCrashedError,
} from "@liteutils/domain"
import { workerSlotMachine } from "@liteutils/machines"
import { JobWorkerHost, type JobWorkerEvent, type WorkerJobRequest } from "@liteutils/services"

export type JobLane = "foreground" | "background"

/**
 * One core stays available to the page itself. Foreground runs use slot 0;
 * background runs use the other slots. With a single slot both lanes share it,
 * and a foreground run is scheduled before the next background item.
 */
export const poolSizeFor = (hardwareConcurrency: number | undefined): number => {
  const cores = hardwareConcurrency ?? 1
  return Math.max(1, Math.min(4, cores - 1))
}

export interface JobPoolApi {
  readonly size: number
  readonly run: (
    request: WorkerJobRequest,
    lane?: JobLane,
  ) => Stream.Stream<JobWorkerEvent, ToolError>
  readonly activeCount: Effect.Effect<number>
}

export class JobPool extends Context.Service<JobPool, JobPoolApi>()("@liteutils/web/JobPool") {}

interface Waiter {
  readonly lane: JobLane
  readonly resume: (slot: number) => void
}

interface MarkerState {
  readonly pct: number
  readonly stage: string
  readonly done: boolean
}

type Marker =
  | { readonly type: "progress"; readonly pct: number; readonly stage: string }
  | { readonly type: "result"; readonly result: unknown }
  | { readonly type: "failed"; readonly message: string }
  | { readonly type: "crashed"; readonly reason: string }
  | { readonly type: "cancelled"; readonly message: string }

const laneRank = (lane: JobLane): number => (lane === "foreground" ? 0 : 1)

const slotFor = (size: number, lane: JobLane, leased: ReadonlySet<number>): number | undefined => {
  if (size === 1) return leased.has(0) ? undefined : 0
  if (lane === "foreground") return leased.has(0) ? undefined : 0
  for (let index = 1; index < size; index += 1) {
    if (!leased.has(index)) return index
  }
  return undefined
}

const describeSnapshotError = (error: unknown, fallback: string): string =>
  typeof error === "string" && error.length > 0 ? error : fallback

export const jobPoolLayer = (options?: {
  readonly size?: number
  readonly idleTtlMs?: number
}): Layer.Layer<JobPool, never, JobWorkerHost> =>
  Layer.effect(
    JobPool,
    Effect.gen(function* () {
      const size = Math.max(
        1,
        options?.size ?? poolSizeFor(globalThis.navigator?.hardwareConcurrency),
      )
      const idleTtlMs = options?.idleTtlMs ?? 60_000
      const actors = yield* Effect.forEach(
        Array.from({ length: size }, (_, index) => String(index)),
        (slotId) =>
          createEffectActor(workerSlotMachine, {
            input: { slotId, idleTtlMs },
          }),
        { concurrency: "unbounded" },
      )

      const waiters: Array<Waiter> = []
      const leased = new Set<number>()
      let active = 0

      const drain = (): void => {
        const ordered = waiters
          .map((waiter, index) => ({ waiter, index }))
          .toSorted(
            (left, right) =>
              laneRank(left.waiter.lane) - laneRank(right.waiter.lane) || left.index - right.index,
          )
        for (const { waiter } of ordered) {
          const slot = slotFor(size, waiter.lane, leased)
          if (slot === undefined) continue
          leased.add(slot)
          active += 1
          const index = waiters.indexOf(waiter)
          if (index >= 0) waiters.splice(index, 1)
          waiter.resume(slot)
        }
      }

      const release = (slot: number): void => {
        if (!leased.delete(slot)) return
        active -= 1
        drain()
      }

      const acquire = (lane: JobLane): Effect.Effect<number> =>
        Effect.callback((resume) => {
          const waiter: Waiter = { lane, resume: (slot) => resume(Effect.succeed(slot)) }
          waiters.push(waiter)
          drain()
          return Effect.sync(() => {
            const index = waiters.indexOf(waiter)
            if (index >= 0) waiters.splice(index, 1)
          })
        })

      const prepare = (actor: (typeof actors)[number]): Effect.Effect<void, ToolExecutionError> =>
        Effect.gen(function* () {
          const snapshot = actor.getSnapshot()
          if (snapshot.matches("crashed")) {
            yield* send(actor, { type: "RETRY" })
            yield* waitFor(actor, (state) => state.matches("cold"))
            return
          }
          if (!snapshot.matches("cold") && !snapshot.matches("ready")) {
            yield* waitFor(actor, (state) => state.matches("cold") || state.matches("ready"))
          }
        }).pipe(
          Effect.mapError(
            (cause) =>
              new ToolExecutionError({
                toolSlug: "job-pool",
                message: String(cause),
              }),
          ),
        )

      const markersFor = (actor: (typeof actors)[number], jobId: string): Stream.Stream<Marker> =>
        snapshots(actor).pipe(
          Stream.filter((snapshot) => snapshot.context.job?.jobId === jobId),
          Stream.mapAccum(
            () => ({ pct: -1, stage: "", done: false }) satisfies MarkerState,
            (
              last: MarkerState,
              snapshot: SnapshotFrom<typeof workerSlotMachine>,
            ): readonly [MarkerState, ReadonlyArray<Marker>] => {
              if (last.done) return [last, []]
              if (snapshot.matches("running")) {
                const pct = snapshot.context.progress
                const stage = snapshot.context.stage
                if (pct === last.pct && stage === last.stage) return [last, []]
                return [{ pct, stage, done: false }, [{ type: "progress", pct, stage }]]
              }
              if (snapshot.matches("ready")) {
                const error = snapshot.context.error
                return [
                  { ...last, done: true },
                  [
                    error === null
                      ? { type: "result", result: snapshot.context.result }
                      : { type: "failed", message: error },
                  ],
                ]
              }
              if (snapshot.matches("crashed")) {
                return [
                  { ...last, done: true },
                  [
                    {
                      type: "crashed",
                      reason: describeSnapshotError(snapshot.context.error, "The worker crashed."),
                    },
                  ],
                ]
              }
              if (snapshot.matches("cold") || snapshot.matches("cancelling")) {
                return [
                  { ...last, done: true },
                  [
                    {
                      type: "cancelled",
                      message: "The job was cancelled.",
                    },
                  ],
                ]
              }
              return [last, []]
            },
          ),
          Stream.takeUntil((marker) => marker.type === "result"),
        )

      const run = (
        request: WorkerJobRequest,
        lane: JobLane = "foreground",
      ): Stream.Stream<JobWorkerEvent, ToolError> =>
        Stream.scoped(
          Stream.fromEffect(
            Effect.acquireRelease(acquire(lane), (slot) =>
              Effect.gen(function* () {
                const actor = actors[slot]
                if (actor === undefined) return
                const snapshot = actor.getSnapshot()
                if (snapshot.context.job?.jobId === request.jobId && snapshot.matches("running")) {
                  yield* send(actor, { type: "CANCEL" })
                }
                release(slot)
              }),
            ),
          ).pipe(
            Stream.flatMap((slot) => {
              const actor = actors[slot]
              if (actor === undefined) {
                return Stream.fail(
                  new WorkerCrashedError({
                    engineId: `job-slot-${slot}`,
                    reason: "The job pool leased an unknown slot.",
                  }),
                )
              }
              return Stream.unwrap(
                Effect.gen(function* () {
                  yield* prepare(actor)
                  yield* send(actor, { type: "RUN", job: request })
                  return markersFor(actor, request.jobId).pipe(
                    Stream.mapEffect((marker): Effect.Effect<JobWorkerEvent, ToolError> => {
                      switch (marker.type) {
                        case "progress":
                          return Effect.succeed({
                            type: "progress",
                            pct: marker.pct,
                            stage: marker.stage,
                          })
                        case "result":
                          return Effect.succeed({
                            type: "result",
                            result: marker.result,
                          })
                        case "failed":
                          return Effect.fail(
                            new ToolExecutionError({
                              toolSlug: request.jobId,
                              message: marker.message,
                            }),
                          )
                        case "crashed":
                          return Effect.fail(
                            new WorkerCrashedError({
                              engineId: `job-slot-${slot}`,
                              reason: marker.reason,
                            }),
                          )
                        case "cancelled":
                          return Effect.fail(new CancelledError({ reason: marker.message }))
                        default: {
                          const exhaustive: never = marker
                          return exhaustive
                        }
                      }
                    }),
                  )
                }),
              )
            }),
          ),
        )

      return JobPool.of({
        size,
        run,
        activeCount: Effect.sync(() => active),
      })
    }),
  )
