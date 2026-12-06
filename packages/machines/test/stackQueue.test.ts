// oxlint-disable effecttsgo/strict-effect-provide -- each test is an application entry point
import { assert, describe, it } from "@effect/vitest"
import { Deferred, Effect, Layer } from "effect"
import { TestClock } from "effect/testing"
import { createEffectActor, send, waitFor } from "@xstate/effect"
import {
  StepFailure,
  StepRunner,
  type FlowEntry,
  type Item,
  type PlannedStep,
} from "@liteutils/flow"
import type { StackItem, StackRecord, StackStoreApi, StackOutputFile } from "../src/index.ts"
import { StackStore, stackQueueMachine } from "../src/index.ts"

const RETENTION = 7 * 24 * 60 * 60 * 1000

const resize: FlowEntry = {
  slug: "image-resize",
  name: "Resize Image",
  impl: "image-resize",
  kind: "job",
  accepts: ["image"],
  featured: true,
  io: {
    in: { type: "files", tokens: ["image"], arity: "one" },
    out: { type: "files", tokens: ["image"], arity: "one" },
  },
}

const merge: FlowEntry = {
  slug: "image-merge",
  name: "Merge Images",
  impl: "image-merge",
  kind: "job",
  accepts: ["image"],
  acceptsMin: 2,
  featured: false,
  io: {
    in: { type: "files", tokens: ["image"], arity: "many" },
    out: { type: "files", tokens: ["image"], arity: "one" },
  },
}

const lookup = (slug: string): FlowEntry | undefined =>
  slug === "image-resize" ? resize : slug === "image-merge" ? merge : undefined

const item = (id: string, size = 10): StackItem => ({
  id,
  path: `${id}.png`,
  size,
  status: "queued",
  step: 0,
  pct: 0,
  outputs: [],
})

const toolStack = (
  id: string,
  createdAt: number,
  items: ReadonlyArray<StackItem>,
  overrides: Partial<StackRecord> = {},
): StackRecord => ({
  id,
  name: `Stack ${id}`,
  source: {
    type: "tool",
    step: {
      id: "step-1",
      tool: "image-resize",
      impl: "image-resize",
      v: 1,
      values: {},
    },
  },
  delivery: { naming: "{name}.{ext}", deliver: "auto" },
  fanIn: "stop",
  status: "running",
  createdAt,
  items,
  ...overrides,
})

const recipeStack = (
  id: string,
  items: ReadonlyArray<StackItem>,
  fanIn: StackRecord["fanIn"] = "stop",
): StackRecord =>
  toolStack(id, 1, items, {
    fanIn,
    source: {
      type: "recipe",
      recipe: {
        schema: 2,
        id: "recipe-1",
        name: "Resize then merge",
        steps: [
          {
            id: "resize-step",
            tool: "image-resize",
            impl: "image-resize",
            v: 1,
            values: {},
            mode: "each",
          },
          {
            id: "merge-step",
            tool: "image-merge",
            impl: "image-merge",
            v: 1,
            values: {},
            mode: "all",
          },
        ],
        output: { naming: "{name}.{ext}", deliver: "auto" },
        origin: "user",
        createdAt: 0,
        updatedAt: 0,
      },
    },
  })

interface Waiter {
  readonly deferred: Deferred.Deferred<void>
  released: boolean
}

interface Harness {
  readonly calls: Array<{
    readonly step: PlannedStep
    readonly items: ReadonlyArray<Item>
  }>
  readonly waiters: Array<Waiter>
  active: number
  maxActive: number
  hold: boolean
  fail: ((step: PlannedStep, items: ReadonlyArray<Item>, index: number) => string | null) | null
}

const harness = (hold = false): Harness => ({
  calls: [],
  waiters: [],
  active: 0,
  maxActive: 0,
  hold,
  fail: null,
})

const runnerLayer = (state: Harness): Layer.Layer<StepRunner> =>
  Layer.succeed(
    StepRunner,
    StepRunner.of({
      run: (step, _values, items) =>
        Effect.gen(function* () {
          const index = state.calls.length
          state.calls.push({ step, items })
          state.active += 1
          state.maxActive = Math.max(state.maxActive, state.active)
          return yield* Effect.gen(function* () {
            if (state.hold) {
              const deferred = yield* Deferred.make<void>()
              state.waiters.push({ deferred, released: false })
              yield* Deferred.await(deferred)
            }
            const failure = state.fail?.(step, items, index) ?? null
            if (failure !== null) return yield* new StepFailure({ message: failure })
            return {
              result: { blocks: [], primaryText: "ok" },
              items,
            }
          }).pipe(
            Effect.ensuring(
              Effect.sync(() => {
                state.active -= 1
              }),
            ),
          )
        }),
    }),
  )

const eventually = (predicate: () => boolean): Effect.Effect<void> =>
  Effect.gen(function* () {
    while (!predicate()) {
      yield* Effect.yieldNow
    }
  })

const waitCalls = (state: Harness, count: number): Effect.Effect<void> =>
  eventually(() => state.calls.length >= count)

const releaseCurrent = (state: Harness): Effect.Effect<void> =>
  Effect.gen(function* () {
    for (const waiter of state.waiters) {
      if (waiter.released) continue
      waiter.released = true
      yield* Deferred.succeed(waiter.deferred, undefined)
    }
  })

const releaseAll = (state: Harness): Effect.Effect<void> =>
  Effect.gen(function* () {
    state.hold = false
    yield* releaseCurrent(state)
  })

const releaseOne = (state: Harness): Effect.Effect<void> =>
  Effect.gen(function* () {
    const waiter = state.waiters.find((candidate) => !candidate.released)
    if (waiter === undefined) return
    waiter.released = true
    yield* Deferred.succeed(waiter.deferred, undefined)
  })

interface FakeStore {
  readonly api: StackStoreApi
  readonly records: Map<string, StackRecord>
  readonly outputWrites: Array<{ stackId: string; itemId: string; files: number }>
  readonly pruned: Array<{ stackId: string; keep: ReadonlyArray<string> }>
  readonly removed: Array<string>
}

const fakeStore = (seed: ReadonlyArray<StackRecord> = []): FakeStore => {
  const records = new Map(seed.map((record) => [record.id, record]))
  const outputWrites: FakeStore["outputWrites"] = []
  const pruned: FakeStore["pruned"] = []
  const removed: FakeStore["removed"] = []
  const api: StackStoreApi = {
    load: Effect.sync(() => [...records.values()]),
    save: (record) =>
      Effect.sync(() => {
        records.set(record.id, record)
      }),
    remove: (stackId) =>
      Effect.sync(() => {
        removed.push(stackId)
        records.delete(stackId)
      }),
    readInput: (_stackId, _itemId, path) =>
      Effect.succeed(
        new File(["input"], path.split("/").at(-1) ?? "input.png", {
          type: "image/png",
        }),
      ),
    writeOutputs: (stackId, itemId, files: ReadonlyArray<StackOutputFile>) =>
      Effect.sync(() => {
        outputWrites.push({ stackId, itemId, files: files.length })
        return files.map((entry) => ({
          path: entry.path,
          size: entry.file.size,
          mime: entry.file.type || "application/octet-stream",
        }))
      }),
    pruneInputs: (stack, keep) =>
      Effect.sync(() => {
        pruned.push({ stackId: stack.id, keep })
      }),
    cleanup: (now, retentionMs) =>
      Effect.sync(() => {
        const expired = [...records.values()]
          .filter(
            (record) => record.settledAt !== undefined && now - record.settledAt >= retentionMs,
          )
          .map((record) => record.id)
        for (const id of expired) records.delete(id)
        return expired
      }),
  }
  return { api, records, outputWrites, pruned, removed }
}

const services = (store: FakeStore, state: Harness): Layer.Layer<StepRunner | StackStore> =>
  Layer.mergeAll(Layer.succeed(StackStore, store.api), runnerLayer(state))

const startQueue = (
  options: {
    readonly concurrency?: number
    readonly memoryLimitBytes?: number
  } = {},
) =>
  createEffectActor(stackQueueMachine, {
    input: {
      concurrency: options.concurrency ?? 4,
      memoryLimitBytes: options.memoryLimitBytes ?? 512 * 1024 * 1024,
      retentionMs: RETENTION,
      lookup,
    },
  })

type QueueActor = Effect.Success<ReturnType<typeof startQueue>>

const ready = (actor: QueueActor) =>
  waitFor(actor, (state) => state.matches("ready"), { timeout: "5 seconds" })

const allDone = (state: { readonly context: { readonly stacks: ReadonlyArray<StackRecord> } }) =>
  state.context.stacks.length > 0 &&
  state.context.stacks.every((stack) => stack.status === "done" || stack.status === "cancelled")

describe("stackQueueMachine", () => {
  it.effect("runs stacks FIFO across stacks", () => {
    const state = harness()
    const store = fakeStore()
    return Effect.gen(function* () {
      const actor = yield* startQueue({ concurrency: 1 })
      yield* ready(actor)
      yield* send(actor, {
        type: "CREATE",
        stack: toolStack("a", 1, [item("a1"), item("a2")]),
      })
      yield* send(actor, {
        type: "CREATE",
        stack: toolStack("b", 2, [item("b1")]),
      })
      yield* waitFor(actor, allDone, { timeout: "5 seconds" })
      assert.deepStrictEqual(
        state.calls.map((call) => call.items[0]?.source),
        ["a1", "a2", "b1"],
      )
      assert.strictEqual(store.records.get("a")?.status, "done")
      assert.strictEqual(store.records.get("b")?.status, "done")
    }).pipe(Effect.provide(services(store, state)), Effect.scoped)
  })

  it.effect("caps concurrent runs at the configured concurrency", () => {
    const state = harness(true)
    const store = fakeStore()
    return Effect.gen(function* () {
      const actor = yield* startQueue({ concurrency: 2 })
      yield* ready(actor)
      yield* send(actor, {
        type: "CREATE",
        stack: toolStack("a", 1, [item("a1"), item("a2"), item("a3"), item("a4")]),
      })
      yield* waitFor(
        actor,
        (snapshot) =>
          snapshot.context.stacks[0]?.items.filter((entry) => entry.status === "running").length ===
          2,
        { timeout: "5 seconds" },
      )
      yield* waitCalls(state, 2)
      assert.strictEqual(state.maxActive, 2)

      yield* releaseOne(state)
      yield* waitFor(
        actor,
        (snapshot) =>
          snapshot.context.stacks[0]?.items.filter((entry) => entry.status === "done").length === 1,
        { timeout: "5 seconds" },
      )
      yield* waitCalls(state, 3)
      assert.strictEqual(state.calls.length, 3)
      assert.strictEqual(state.maxActive, 2)

      yield* releaseAll(state)
      yield* waitFor(actor, allDone, { timeout: "5 seconds" })
      yield* waitCalls(state, 4)
      assert.strictEqual(state.calls.length, 4)
      assert.strictEqual(state.maxActive, 2)
    }).pipe(Effect.provide(services(store, state)), Effect.scoped)
  })

  it.effect("never lets inputs in flight exceed the memory guard", () => {
    const state = harness(true)
    const store = fakeStore()
    return Effect.gen(function* () {
      const actor = yield* startQueue({ concurrency: 3, memoryLimitBytes: 100 })
      yield* ready(actor)
      yield* send(actor, {
        type: "CREATE",
        stack: toolStack("a", 1, [item("a1", 60), item("a2", 60), item("a3", 60)]),
      })
      yield* waitFor(
        actor,
        (snapshot) => snapshot.context.stacks[0]?.items[0]?.status === "running",
        { timeout: "5 seconds" },
      )
      yield* waitCalls(state, 1)
      assert.strictEqual(state.maxActive, 1)

      yield* releaseOne(state)
      yield* waitFor(actor, (snapshot) => snapshot.context.stacks[0]?.items[0]?.status === "done", {
        timeout: "5 seconds",
      })
      yield* waitCalls(state, 2)
      assert.strictEqual(state.calls.length, 2)
      assert.strictEqual(state.maxActive, 1)

      yield* releaseAll(state)
      yield* waitFor(actor, allDone, { timeout: "5 seconds" })
      assert.strictEqual(state.maxActive, 1)
    }).pipe(Effect.provide(services(store, state)), Effect.scoped)
  })

  it.effect("runs one item larger than the memory limit alone", () => {
    const state = harness(true)
    const store = fakeStore()
    return Effect.gen(function* () {
      const actor = yield* startQueue({ concurrency: 2, memoryLimitBytes: 100 })
      yield* ready(actor)
      yield* send(actor, {
        type: "CREATE",
        stack: toolStack("a", 1, [item("big", 150), item("small", 10)]),
      })
      yield* waitFor(
        actor,
        (snapshot) => snapshot.context.stacks[0]?.items[0]?.status === "running",
        { timeout: "5 seconds" },
      )
      yield* waitCalls(state, 1)
      yield* releaseOne(state)
      yield* waitFor(actor, (snapshot) => snapshot.context.stacks[0]?.items[0]?.status === "done", {
        timeout: "5 seconds",
      })
      yield* waitCalls(state, 2)
      assert.strictEqual(state.calls.length, 2)
      assert.strictEqual(state.maxActive, 1)
      yield* releaseAll(state)
      yield* waitFor(actor, allDone, { timeout: "5 seconds" })
    }).pipe(Effect.provide(services(store, state)), Effect.scoped)
  })

  it.effect("pause stops starting work and resume continues it", () => {
    const state = harness(true)
    const store = fakeStore()
    return Effect.gen(function* () {
      const actor = yield* startQueue({ concurrency: 2 })
      yield* ready(actor)
      yield* send(actor, {
        type: "CREATE",
        stack: toolStack("a", 1, [item("a1"), item("a2"), item("a3"), item("a4")]),
      })
      yield* waitFor(
        actor,
        (snapshot) =>
          snapshot.context.stacks[0]?.items.filter((entry) => entry.status === "running").length ===
          2,
        { timeout: "5 seconds" },
      )
      yield* waitCalls(state, 2)
      yield* send(actor, { type: "PAUSE", stackId: "a" })
      yield* waitFor(actor, (snapshot) => snapshot.context.stacks[0]?.status === "paused", {
        timeout: "5 seconds",
      })
      yield* releaseCurrent(state)
      yield* waitFor(
        actor,
        (snapshot) =>
          snapshot.context.stacks[0]?.items.filter((entry) => entry.status === "done").length === 2,
        { timeout: "5 seconds" },
      )
      assert.strictEqual(state.calls.length, 2)

      yield* send(actor, { type: "RESUME", stackId: "a" })
      yield* waitFor(
        actor,
        (snapshot) =>
          snapshot.context.stacks[0]?.items.filter((entry) => entry.status === "running").length ===
          2,
        { timeout: "5 seconds" },
      )
      yield* waitCalls(state, 4)
      yield* releaseAll(state)
      yield* waitFor(actor, allDone, { timeout: "5 seconds" })
      yield* waitCalls(state, 4)
      assert.strictEqual(state.calls.length, 4)
    }).pipe(Effect.provide(services(store, state)), Effect.scoped)
  })

  it.effect("cancel aborts running items and cancels queued ones", () => {
    const state = harness(true)
    const store = fakeStore()
    return Effect.gen(function* () {
      const actor = yield* startQueue({ concurrency: 2 })
      yield* ready(actor)
      yield* send(actor, {
        type: "CREATE",
        stack: toolStack("a", 1, [item("a1"), item("a2"), item("a3")]),
      })
      yield* waitFor(
        actor,
        (snapshot) =>
          snapshot.context.stacks[0]?.items.filter((entry) => entry.status === "running").length ===
          2,
        { timeout: "5 seconds" },
      )
      yield* waitCalls(state, 2)
      yield* send(actor, { type: "CANCEL", stackId: "a" })
      const snapshot = yield* waitFor(
        actor,
        (state) => state.context.stacks[0]?.status === "cancelled",
        { timeout: "5 seconds" },
      )
      assert.deepStrictEqual(
        snapshot.context.stacks[0]?.items.map((entry) => entry.status),
        ["cancelled", "cancelled", "cancelled"],
      )
      yield* eventually(() => state.active === 0)
      assert.strictEqual(state.calls.length, 2)
      assert.strictEqual(store.records.get("a")?.status, "cancelled")
    }).pipe(Effect.provide(services(store, state)), Effect.scoped)
  })

  it.effect("retries one failed item without rerunning the others", () => {
    const state = harness()
    state.fail = (step, items, index) =>
      step.stepId === "step-1" && items[0]?.source === "a1" && index === 0 ? "bad image" : null
    const store = fakeStore()
    return Effect.gen(function* () {
      const actor = yield* startQueue({ concurrency: 2 })
      yield* ready(actor)
      yield* send(actor, {
        type: "CREATE",
        stack: toolStack("a", 1, [item("a1"), item("a2")]),
      })
      yield* waitFor(actor, allDone, { timeout: "5 seconds" })
      let snapshot = actor.getSnapshot()
      assert.strictEqual(snapshot.context.stacks[0]?.items[0]?.status, "failed")
      assert.strictEqual(snapshot.context.stacks[0]?.items[1]?.status, "done")

      yield* send(actor, { type: "RETRY_ITEM", stackId: "a", itemId: "a1" })
      snapshot = yield* waitFor(
        actor,
        (state) =>
          state.context.stacks[0]?.status === "done" &&
          state.context.stacks[0]?.items[0]?.status === "done",
        { timeout: "5 seconds" },
      )
      assert.strictEqual(snapshot.context.stacks[0]?.items[0]?.status, "done")
      assert.strictEqual(state.calls.length, 3)
    }).pipe(Effect.provide(services(store, state)), Effect.scoped)
  })

  it.effect("blocks a fan-in with failures and continues without them", () => {
    const state = harness()
    state.fail = (step, items) =>
      step.stepId === "resize-step" && items[0]?.source === "a1" ? "bad image" : null
    const store = fakeStore()
    return Effect.gen(function* () {
      const actor = yield* startQueue({ concurrency: 2 })
      yield* ready(actor)
      yield* send(actor, {
        type: "CREATE",
        stack: recipeStack("a", [item("a1"), item("a2")]),
      })
      const blocked = yield* waitFor(
        actor,
        (snapshot) =>
          snapshot.context.stacks[0]?.items.every(
            (entry) => entry.status === "failed" || entry.status === "done",
          ) === true &&
          snapshot.context.blocked.includes("a") &&
          snapshot.context.stacks[0]?.combined === undefined,
        { timeout: "5 seconds" },
      )
      assert.strictEqual(blocked.context.stacks[0]?.items[0]?.status, "failed")
      assert.strictEqual(state.calls.length, 2)

      yield* send(actor, { type: "CONTINUE_WITHOUT_FAILED", stackId: "a" })
      const done = yield* waitFor(actor, allDone, { timeout: "5 seconds" })
      assert.strictEqual(done.context.stacks[0]?.items[0]?.status, "skipped")
      assert.strictEqual(done.context.stacks[0]?.combined?.status, "done")
      const mergeCall = state.calls.find((call) => call.step.stepId === "merge-step")
      assert.strictEqual(mergeCall?.items.length, 1)
      assert.strictEqual(mergeCall?.items[0]?.source, "a2")
    }).pipe(Effect.provide(services(store, state)), Effect.scoped)
  })

  it.effect("blocks a fan-in with failures and retries them", () => {
    let attempts = 0
    const state = harness()
    state.fail = (step, items) => {
      if (step.stepId !== "resize-step" || items[0]?.source !== "a1") return null
      attempts += 1
      return attempts === 1 ? "bad image" : null
    }
    const store = fakeStore()
    return Effect.gen(function* () {
      const actor = yield* startQueue({ concurrency: 2 })
      yield* ready(actor)
      yield* send(actor, {
        type: "CREATE",
        stack: recipeStack("a", [item("a1"), item("a2")]),
      })
      yield* waitFor(
        actor,
        (snapshot) =>
          snapshot.context.blocked.includes("a") &&
          snapshot.context.stacks[0]?.items[0]?.status === "failed",
        { timeout: "5 seconds" },
      )
      assert.strictEqual(
        state.calls.some((call) => call.step.stepId === "merge-step"),
        false,
      )

      yield* send(actor, { type: "RETRY_FAILED", stackId: "a" })
      const done = yield* waitFor(actor, allDone, { timeout: "5 seconds" })
      assert.strictEqual(done.context.blocked.includes("a"), false)
      assert.strictEqual(done.context.stacks[0]?.combined?.status, "done")
      const mergeCall = state.calls.find((call) => call.step.stepId === "merge-step")
      assert.strictEqual(mergeCall?.items.length, 2)
    }).pipe(Effect.provide(services(store, state)), Effect.scoped)
  })

  it.effect("skip-failed mode fans in without blocking", () => {
    const state = harness()
    state.fail = (step, items) =>
      step.stepId === "resize-step" && items[0]?.source === "a1" ? "bad image" : null
    const store = fakeStore()
    return Effect.gen(function* () {
      const actor = yield* startQueue({ concurrency: 2 })
      yield* ready(actor)
      yield* send(actor, {
        type: "CREATE",
        stack: recipeStack("a", [item("a1"), item("a2")], "skip-failed"),
      })
      const done = yield* waitFor(actor, allDone, { timeout: "5 seconds" })
      assert.strictEqual(done.context.stacks[0]?.items[0]?.status, "skipped")
      assert.strictEqual(done.context.stacks[0]?.combined?.status, "done")
      assert.strictEqual(done.context.blocked.includes("a"), false)
    }).pipe(Effect.provide(services(store, state)), Effect.scoped)
  })

  it.effect("marks running items interrupted on restart and waits for resume", () => {
    const state = harness()
    const store = fakeStore([
      toolStack("a", 1, [{ ...item("a1"), status: "running", pct: 50 }, item("a2")]),
    ])
    return Effect.gen(function* () {
      const actor = yield* startQueue({ concurrency: 2 })
      const snapshot = yield* ready(actor)
      assert.strictEqual(snapshot.context.stacks[0]?.items[0]?.status, "interrupted")
      assert.strictEqual(snapshot.context.stacks[0]?.items[1]?.status, "queued")
      assert.strictEqual(snapshot.context.stacks[0]?.status, "paused")
      assert.strictEqual(state.calls.length, 0)

      yield* send(actor, { type: "RESUME", stackId: "a" })
      const done = yield* waitFor(actor, allDone, { timeout: "5 seconds" })
      assert.strictEqual(done.context.stacks[0]?.items[0]?.status, "interrupted")
      assert.strictEqual(done.context.stacks[0]?.items[1]?.status, "done")
      assert.deepStrictEqual(store.pruned.find((entry) => entry.stackId === "a")?.keep, ["a1"])
    }).pipe(Effect.provide(services(store, state)), Effect.scoped)
  })

  it.effect("cleans up settled stacks after the retention window", () => {
    const state = harness()
    const settled = {
      ...toolStack("old", 1, [{ ...item("a1"), status: "done" as const, pct: 100, outputs: [] }], {
        status: "done" as const,
        settledAt: 0,
      }),
    }
    const store = fakeStore([settled])
    return Effect.gen(function* () {
      const actor = yield* startQueue()
      yield* ready(actor)
      assert.strictEqual(store.records.size, 1)

      yield* TestClock.adjust("8 days")
      yield* send(actor, { type: "CLEANUP" })
      yield* waitFor(actor, (snapshot) => snapshot.context.stacks.length === 0, {
        timeout: "5 seconds",
      })
      assert.strictEqual(store.records.size, 0)
      assert.strictEqual(state.calls.length, 0)
    }).pipe(Effect.provide(services(store, state)), Effect.scoped)
  })
})
