import { Cause, Effect, Schema, Stream } from "effect"
import { createEffectEventStreamLogic, createEffectLogic, setupEffect } from "@xstate/effect"
import { WasmLoader, WorkerPool } from "@liteutils/services"

const loadEngine = createEffectEventStreamLogic({
  schemas: {
    input: Schema.Struct({ engineId: Schema.String }),
  },
  stream: ({ input }) =>
    Stream.unwrap(
      Effect.gen(function* () {
        const loader = yield* WasmLoader
        return loader.load(input.engineId).pipe(
          Stream.map((pct) => ({
            type: "LOAD_PROGRESS" as const,
            pct: Math.round(pct * 100),
          })),
        )
      }),
    ),
})

const terminateEngine = createEffectLogic({
  schemas: {
    input: Schema.Struct({ engineId: Schema.String }),
  },
  effect: ({ input }) =>
    Effect.gen(function* () {
      const loader = yield* WasmLoader
      const pool = yield* WorkerPool
      yield* loader.terminate(input.engineId)
      yield* pool.terminate(input.engineId)
    }),
})

export const WorkerSlotContext = Schema.Struct({
  engineId: Schema.String,
  idleTtlMs: Schema.Finite,
  progress: Schema.Finite,
  error: Schema.NullOr(Schema.String),
})
export type WorkerSlotContext = typeof WorkerSlotContext.Type

export const WorkerSlotInput = Schema.Struct({
  engineId: Schema.String,
  idleTtlMs: Schema.Finite,
})
export type WorkerSlotInput = typeof WorkerSlotInput.Type

export const workerSlotMachine = setupEffect({
  schemas: {
    input: WorkerSlotInput,
    context: WorkerSlotContext,
    events: {
      LOAD: Schema.Struct({}),
      ACQUIRE: Schema.Struct({}),
      RELEASE: Schema.Struct({}),
      TERMINATE: Schema.Struct({}),
      RETRY: Schema.Struct({}),
      CRASHED: Schema.Struct({ reason: Schema.String }),
      CANCEL: Schema.Struct({}),
      LOAD_PROGRESS: Schema.Struct({ pct: Schema.Finite }),
    },
  },
  actors: { loadEngine, terminateEngine },
  delays: {
    idleTtl: ({ context }) => context.idleTtlMs,
  },
}).createMachine({
  id: "workerSlot",
  initial: "cold",
  context: ({ input }) => ({
    engineId: input.engineId,
    idleTtlMs: input.idleTtlMs,
    progress: 0,
    error: null,
  }),
  states: {
    cold: {
      on: {
        LOAD: {
          target: "loading",
          context: { progress: 0, error: null },
        },
      },
    },
    loading: {
      invoke: {
        src: "loadEngine",
        input: ({ context }) => ({ engineId: context.engineId }),
        onDone: { target: "ready" },
        onError: ({ event }) => ({
          target: "crashed",
          context: { error: Cause.pretty(event.error.cause) },
        }),
      },
      on: {
        LOAD_PROGRESS: { context: ({ event }) => ({ progress: event.pct }) },
        CANCEL: { target: "cold" },
      },
    },
    ready: {
      after: {
        idleTtl: { target: "terminating" },
      },
      on: {
        ACQUIRE: { target: "busy" },
        TERMINATE: { target: "terminating" },
        CRASHED: ({ event }) => ({
          target: "crashed",
          context: { error: event.reason },
        }),
      },
    },
    busy: {
      on: {
        RELEASE: { target: "ready" },
        TERMINATE: { target: "terminating" },
        CRASHED: ({ event }) => ({
          target: "crashed",
          context: { error: event.reason },
        }),
      },
    },
    terminating: {
      invoke: {
        src: "terminateEngine",
        input: ({ context }) => ({ engineId: context.engineId }),
        onDone: { target: "cold" },
        onError: ({ event }) => ({
          target: "crashed",
          context: { error: Cause.pretty(event.error.cause) },
        }),
      },
    },
    crashed: {
      on: {
        RETRY: {
          target: "cold",
          context: { progress: 0, error: null },
        },
        TERMINATE: { target: "cold" },
      },
    },
  },
})
