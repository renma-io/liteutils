// oxlint-disable effecttsgo/strict-effect-provide -- each test is an application entry point
import { assert, describe, it } from "@effect/vitest"
import { Deferred, Effect, Fiber, Layer, Stream } from "effect"
import { WorkerCrashedError } from "@liteutils/domain"
import {
  JobWorkerHost,
  type JobWorkerChannel,
  type JobWorkerEvent,
  type JobWorkerRequest,
} from "@liteutils/services"
import { JobPool, jobPoolLayer, poolSizeFor } from "./JobPool.ts"

interface Started {
  readonly slotId: string
  readonly jobId: string
}

interface FakeHost {
  readonly layer: Layer.Layer<JobWorkerHost>
  readonly starts: Array<Started>
  readonly slotRuns: Map<string, number>
  readonly release: (jobId: string) => Effect.Effect<void>
  readonly crash: (jobId: string) => Effect.Effect<void>
}

const request = (jobId: string): JobWorkerRequest => ({
  type: "job",
  jobId,
  implId: "fake-job",
  files: [],
  values: {},
  presetSlug: "fake-job",
})

const makeHost = (): FakeHost => {
  const starts: Array<Started> = []
  const slotRuns = new Map<string, number>()
  const gates = new Map<string, Deferred.Deferred<void>>()
  const crashes = new Set<string>()
  const channels = new Map<string, JobWorkerChannel>()

  const channelFor = (slotId: string): JobWorkerChannel => {
    const existing = channels.get(slotId)
    if (existing !== undefined) return existing
    const channel: JobWorkerChannel = {
      run: (job): Stream.Stream<JobWorkerEvent, WorkerCrashedError> => {
        starts.push({ slotId, jobId: job.jobId })
        slotRuns.set(slotId, (slotRuns.get(slotId) ?? 0) + 1)
        return Stream.fromEffect(
          Effect.gen(function* () {
            const gate = yield* Deferred.make<void>()
            gates.set(job.jobId, gate)
            yield* Deferred.await(gate)
            if (crashes.has(job.jobId)) {
              return yield* new WorkerCrashedError({
                engineId: `job-slot-${slotId}`,
                reason: `slot ${slotId} died`,
              })
            }
            return {
              type: "result" as const,
              result: { jobId: job.jobId, slotId },
            } satisfies JobWorkerEvent
          }),
        )
      },
      abort: Effect.void,
      terminate: Effect.void,
    }
    channels.set(slotId, channel)
    return channel
  }

  return {
    layer: Layer.succeed(JobWorkerHost, { open: channelFor }),
    starts,
    slotRuns,
    release: (jobId) =>
      Effect.gen(function* () {
        const gate = gates.get(jobId)
        if (gate === undefined) return yield* Effect.die(`No gate for ${jobId}`)
        yield* Deferred.succeed(gate, undefined)
      }),
    crash: (jobId) =>
      Effect.gen(function* () {
        crashes.add(jobId)
        const gate = gates.get(jobId)
        if (gate === undefined) return yield* Effect.die(`No gate for ${jobId}`)
        yield* Deferred.succeed(gate, undefined)
      }),
  }
}

const waitUntil = (predicate: () => boolean): Effect.Effect<void> =>
  Effect.gen(function* () {
    for (let attempt = 0; attempt < 200; attempt += 1) {
      if (predicate()) return
      yield* Effect.yieldNow
    }
    return yield* Effect.die("The pool did not schedule the expected run.")
  })

const start = (jobId: string, lane: "foreground" | "background") =>
  Effect.gen(function* () {
    const pool = yield* JobPool
    return yield* pool.run(request(jobId), lane).pipe(Stream.runCollect, Effect.forkScoped)
  })

describe("poolSizeFor", () => {
  it("keeps one core for the page and clamps the pool", () => {
    assert.strictEqual(poolSizeFor(undefined), 1)
    assert.strictEqual(poolSizeFor(1), 1)
    assert.strictEqual(poolSizeFor(2), 1)
    assert.strictEqual(poolSizeFor(4), 3)
    assert.strictEqual(poolSizeFor(16), 4)
  })
})

describe("JobPool", () => {
  it.effect("reserves one slot for foreground runs and uses the rest for background", () => {
    const host = makeHost()
    return Effect.gen(function* () {
      const foreground = yield* start("foreground", "foreground")
      const background = yield* start("background", "background")
      yield* waitUntil(() => host.starts.length === 2)
      assert.deepStrictEqual(
        host.starts.map((entry) => [entry.jobId, entry.slotId]),
        [
          ["foreground", "0"],
          ["background", "1"],
        ],
      )
      yield* host.release("foreground")
      yield* host.release("background")
      yield* Fiber.joinAll([foreground, background])
    }).pipe(
      Effect.provide(jobPoolLayer({ size: 3 }).pipe(Layer.provide(host.layer))),
      Effect.scoped,
    )
  })

  it.effect("with one slot, a foreground run goes before the next background item", () => {
    const host = makeHost()
    return Effect.gen(function* () {
      const first = yield* start("background-1", "background")
      yield* waitUntil(() => host.starts.length === 1)
      const second = yield* start("foreground", "foreground")
      const third = yield* start("background-2", "background")
      yield* waitUntil(() => host.starts.length === 1)
      assert.deepStrictEqual(
        host.starts.map((entry) => entry.jobId),
        ["background-1"],
      )

      yield* host.release("background-1")
      yield* waitUntil(() => host.starts.length === 2)
      assert.deepStrictEqual(
        host.starts.map((entry) => entry.jobId),
        ["background-1", "foreground"],
      )

      yield* host.release("foreground")
      yield* waitUntil(() => host.starts.length === 3)
      assert.deepStrictEqual(
        host.starts.map((entry) => entry.jobId),
        ["background-1", "foreground", "background-2"],
      )
      yield* host.release("background-2")
      yield* Fiber.joinAll([first, second, third])
    }).pipe(
      Effect.provide(jobPoolLayer({ size: 1 }).pipe(Layer.provide(host.layer))),
      Effect.scoped,
    )
  })

  it.effect("a crash fails one job while the healthy slot keeps working", () => {
    const host = makeHost()
    return Effect.gen(function* () {
      const crashed = yield* Effect.gen(function* () {
        const pool = yield* JobPool
        return yield* pool
          .run(request("crashed"), "background")
          .pipe(Stream.runCollect, Effect.flip, Effect.forkScoped)
      })
      const healthy = yield* start("healthy", "background")
      yield* waitUntil(() => host.starts.length === 2)

      yield* host.crash("crashed")
      const failure = yield* Fiber.join(crashed)
      assert.strictEqual(failure._tag, "WorkerCrashedError")
      yield* host.release("healthy")
      const healthyEvents = yield* Fiber.join(healthy)
      assert.deepStrictEqual(healthyEvents.at(-1), {
        type: "result",
        result: { jobId: "healthy", slotId: "2" },
      })

      const recovered = yield* start("recovered", "background")
      yield* waitUntil(() => host.starts.length === 3)
      yield* host.release("recovered")
      const recoveredEvents = yield* Fiber.join(recovered)
      assert.deepStrictEqual(recoveredEvents.at(-1), {
        type: "result",
        result: { jobId: "recovered", slotId: "1" },
      })
    }).pipe(
      Effect.provide(jobPoolLayer({ size: 3 }).pipe(Layer.provide(host.layer))),
      Effect.scoped,
    )
  })
})
