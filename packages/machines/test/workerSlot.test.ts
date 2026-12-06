// oxlint-disable effecttsgo/strict-effect-provide -- each test is an application entry point
import { assert, describe, it } from "@effect/vitest"
import { Effect, Layer, Stream } from "effect"
import { TestClock } from "effect/testing"
import { createEffectActor, send, waitFor } from "@xstate/effect"
import {
  JobWorkerHost,
  type JobWorkerChannel,
  type JobWorkerEvent,
  type WorkerJobRequest,
} from "@liteutils/services"
import { WorkerCrashedError } from "@liteutils/domain"
import { workerSlotMachine } from "../src/workerSlotMachine.ts"

interface FakeSlot {
  readonly channel: JobWorkerChannel
  readonly runs: Array<WorkerJobRequest>
  readonly calls: { aborts: number; terminations: number }
}

const job = (jobId: string): WorkerJobRequest => ({
  type: "job",
  jobId,
  implId: "fake-job",
  files: [],
  values: {},
  presetSlug: "fake-job",
})

const fakeHost = (
  script: (request: WorkerJobRequest) => Stream.Stream<JobWorkerEvent, WorkerCrashedError>,
) => {
  const slots = new Map<string, FakeSlot>()
  const opened: Array<string> = []
  const api = {
    open: (slotId: string): JobWorkerChannel => {
      const existing = slots.get(slotId)
      if (existing !== undefined) return existing.channel
      opened.push(slotId)
      const runs: Array<WorkerJobRequest> = []
      const calls = { aborts: 0, terminations: 0 }
      const channel: JobWorkerChannel = {
        run: (request) => {
          runs.push(request)
          return script(request)
        },
        abort: Effect.sync(() => {
          calls.aborts += 1
        }),
        terminate: Effect.sync(() => {
          calls.terminations += 1
        }),
      }
      slots.set(slotId, { channel, runs, calls })
      return channel
    },
  }
  return { layer: Layer.succeed(JobWorkerHost, api), opened, slots }
}

const result = { blocks: [], primaryText: "merged" }

describe("workerSlotMachine", () => {
  it.effect("streams progress and stores the job result", () => {
    const host = fakeHost(() =>
      Stream.make(
        { type: "progress" as const, pct: 40, stage: "Merging" },
        { type: "result" as const, result },
      ),
    )
    return Effect.gen(function* () {
      const actor = yield* createEffectActor(workerSlotMachine, {
        input: { slotId: "0", idleTtlMs: 60_000 },
      })

      yield* send(actor, { type: "RUN", job: job("job-1") })
      const snapshot = yield* waitFor(
        actor,
        (state) => state.matches("ready") && state.context.job?.jobId === "job-1",
        { timeout: "5 seconds" },
      )

      assert.strictEqual(snapshot.context.progress, 100)
      assert.strictEqual(snapshot.context.stage, "Done")
      assert.deepStrictEqual(snapshot.context.result, result)
      assert.strictEqual(snapshot.context.error, null)
      assert.strictEqual(host.opened.length, 1)
    }).pipe(Effect.provide(host.layer), Effect.scoped)
  })

  it.effect("reuses the open channel for the next run", () => {
    let calls = 0
    const host = fakeHost(() => {
      calls += 1
      return Stream.make(
        { type: "progress" as const, pct: calls * 10, stage: `Run ${calls}` },
        { type: "result" as const, result },
      )
    })
    return Effect.gen(function* () {
      const actor = yield* createEffectActor(workerSlotMachine, {
        input: { slotId: "0", idleTtlMs: 60_000 },
      })

      yield* send(actor, { type: "RUN", job: job("job-1") })
      yield* waitFor(actor, (state) => state.matches("ready"))
      yield* send(actor, { type: "RUN", job: job("job-2") })
      const snapshot = yield* waitFor(
        actor,
        (state) => state.matches("ready") && state.context.job?.jobId === "job-2",
        { timeout: "5 seconds" },
      )

      assert.strictEqual(snapshot.context.progress, 100)
      assert.strictEqual(host.opened.length, 1)
      assert.strictEqual(host.slots.get("0")?.runs.length, 2)
    }).pipe(Effect.provide(host.layer), Effect.scoped)
  })

  it.effect("a job failure returns the slot to ready for reuse", () => {
    const host = fakeHost((request) =>
      request.jobId === "job-1"
        ? Stream.make(
            { type: "progress" as const, pct: 10, stage: "Reading" },
            { type: "failed" as const, message: "Two files are corrupt." },
          )
        : Stream.make({ type: "result" as const, result }),
    )
    return Effect.gen(function* () {
      const actor = yield* createEffectActor(workerSlotMachine, {
        input: { slotId: "0", idleTtlMs: 60_000 },
      })

      yield* send(actor, { type: "RUN", job: job("job-1") })
      const failed = yield* waitFor(
        actor,
        (state) => state.matches("ready") && state.context.error !== null,
        { timeout: "5 seconds" },
      )
      assert.match(failed.context.error ?? "", /corrupt/)

      yield* send(actor, { type: "RUN", job: job("job-2") })
      const succeeded = yield* waitFor(
        actor,
        (state) => state.matches("ready") && state.context.job?.jobId === "job-2",
        { timeout: "5 seconds" },
      )
      assert.strictEqual(succeeded.context.error, null)
      assert.deepStrictEqual(succeeded.context.result, result)
    }).pipe(Effect.provide(host.layer), Effect.scoped)
  })

  it.effect("cancel aborts and terminates the slot", () => {
    const host = fakeHost(() =>
      Stream.make({ type: "progress" as const, pct: 5, stage: "Starting" }).pipe(
        Stream.concat(Stream.never),
      ),
    )
    return Effect.gen(function* () {
      const actor = yield* createEffectActor(workerSlotMachine, {
        input: { slotId: "0", idleTtlMs: 60_000 },
      })

      yield* send(actor, { type: "RUN", job: job("job-1") })
      yield* waitFor(actor, (state) => state.matches("running"), { timeout: "5 seconds" })
      yield* send(actor, { type: "CANCEL" })
      yield* waitFor(actor, (state) => state.matches("cold"), { timeout: "5 seconds" })

      const slot = host.slots.get("0")
      assert.strictEqual(slot?.calls.aborts, 1)
      assert.strictEqual(slot?.calls.terminations, 1)
    }).pipe(Effect.provide(host.layer), Effect.scoped)
  })

  it.effect("a crash only moves this slot to crashed and retry restarts it", () => {
    const host = fakeHost((request) =>
      request.jobId === "job-crash"
        ? Stream.fail(new WorkerCrashedError({ engineId: "job-slot-0", reason: "worker died" }))
        : Stream.make({ type: "result" as const, result }),
    )
    return Effect.gen(function* () {
      const actor = yield* createEffectActor(workerSlotMachine, {
        input: { slotId: "0", idleTtlMs: 60_000 },
      })

      yield* send(actor, { type: "RUN", job: job("job-crash") })
      const crashed = yield* waitFor(actor, (state) => state.matches("crashed"), {
        timeout: "5 seconds",
      })
      assert.match(crashed.context.error ?? "", /worker died/)

      yield* send(actor, { type: "RETRY" })
      yield* send(actor, { type: "RUN", job: job("job-ok") })
      const recovered = yield* waitFor(
        actor,
        (state) => state.matches("ready") && state.context.job?.jobId === "job-ok",
        { timeout: "5 seconds" },
      )
      assert.deepStrictEqual(recovered.context.result, result)
    }).pipe(Effect.provide(host.layer), Effect.scoped)
  })

  it.effect("evicts an idle slot after 60 seconds and starts it lazily again", () => {
    const host = fakeHost(() => Stream.make({ type: "result" as const, result }))
    return Effect.gen(function* () {
      const actor = yield* createEffectActor(workerSlotMachine, {
        input: { slotId: "0", idleTtlMs: 60_000 },
      })

      yield* send(actor, { type: "RUN", job: job("job-1") })
      yield* waitFor(actor, (state) => state.matches("ready"))
      yield* TestClock.adjust("61 seconds")
      yield* waitFor(actor, (state) => state.matches("cold"), { timeout: "5 seconds" })
      assert.strictEqual(host.slots.get("0")?.calls.terminations, 1)

      yield* send(actor, { type: "RUN", job: job("job-2") })
      const snapshot = yield* waitFor(
        actor,
        (state) => state.matches("ready") && state.context.job?.jobId === "job-2",
        { timeout: "5 seconds" },
      )
      assert.strictEqual(snapshot.context.error, null)
      assert.strictEqual(host.opened.length, 1)
    }).pipe(Effect.provide(host.layer), Effect.scoped)
  })
})
