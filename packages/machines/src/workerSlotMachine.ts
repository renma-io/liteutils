import { Cause, Effect, Option, Schema, Stream } from "effect"
import { createEffectEventStreamLogic, createEffectLogic, setupEffect } from "@xstate/effect"
import { ToolError, errorMessage } from "@liteutils/domain"
import { JobWorkerHost, WorkerJobRequest } from "@liteutils/services"

const describeCause = (cause: Cause.Cause<unknown>): string => {
  const failure = Cause.findErrorOption(cause)
  if (Option.isSome(failure)) {
    const error = failure.value
    if (Schema.is(ToolError)(error)) return errorMessage(error)
    if (error instanceof Error && error.message.trim().length > 0) return error.message
  }
  return Cause.pretty(cause)
}

const runJob = createEffectEventStreamLogic({
  schemas: {
    input: Schema.Struct({
      slotId: Schema.String,
      job: WorkerJobRequest,
    }),
  },
  stream: ({ input }) =>
    Stream.unwrap(
      Effect.gen(function* () {
        const host = yield* JobWorkerHost
        const channel = host.open(input.slotId)
        return channel.run(input.job).pipe(
          Stream.map((event) => {
            switch (event.type) {
              case "progress":
                return {
                  type: "PROGRESS" as const,
                  pct: event.pct,
                  stage: event.stage,
                }
              case "result":
                return { type: "JOB_RESULT" as const, result: event.result }
              case "failed":
                return { type: "JOB_FAILED" as const, message: event.message }
              default: {
                const exhaustive: never = event
                return exhaustive
              }
            }
          }),
        )
      }),
    ),
})

const cancelJob = createEffectLogic({
  schemas: {
    input: Schema.Struct({ slotId: Schema.String }),
  },
  effect: ({ input }) =>
    Effect.gen(function* () {
      const host = yield* JobWorkerHost
      const channel = host.open(input.slotId)
      yield* channel.abort
      yield* channel.terminate
    }),
})

const terminateJob = createEffectLogic({
  schemas: {
    input: Schema.Struct({ slotId: Schema.String }),
  },
  effect: ({ input }) =>
    Effect.gen(function* () {
      const host = yield* JobWorkerHost
      yield* host.open(input.slotId).terminate
    }),
})

export const WorkerSlotInput = Schema.Struct({
  slotId: Schema.String,
  idleTtlMs: Schema.Finite,
})
export type WorkerSlotInput = typeof WorkerSlotInput.Type

export const WorkerSlotContext = Schema.Struct({
  slotId: Schema.String,
  idleTtlMs: Schema.Finite,
  job: Schema.NullOr(WorkerJobRequest),
  pending: Schema.NullOr(WorkerJobRequest),
  progress: Schema.Finite,
  stage: Schema.String,
  result: Schema.Unknown,
  error: Schema.NullOr(Schema.String),
})
export type WorkerSlotContext = typeof WorkerSlotContext.Type

const clear = {
  job: null,
  pending: null,
  progress: 0,
  stage: "",
  result: null,
  error: null,
} as const

const beginRun = (job: WorkerJobRequest) => ({
  job,
  pending: null,
  progress: 0,
  stage: "Starting",
  result: null,
  error: null,
})

const requireJob = (context: WorkerSlotContext): WorkerJobRequest => {
  const job = context.job ?? context.pending
  if (job === null) {
    throw new Error("A worker slot entered running without a job.")
  }
  return job
}

export const workerSlotMachine = setupEffect({
  schemas: {
    input: WorkerSlotInput,
    context: WorkerSlotContext,
    events: {
      RUN: Schema.Struct({ job: WorkerJobRequest }),
      PROGRESS: Schema.Struct({ pct: Schema.Finite, stage: Schema.String }),
      JOB_RESULT: Schema.Struct({ result: Schema.Unknown }),
      JOB_FAILED: Schema.Struct({ message: Schema.String }),
      CANCEL: Schema.Struct({}),
      RETRY: Schema.Struct({}),
      TERMINATE: Schema.Struct({}),
    },
  },
  actors: { runJob, cancelJob, terminateJob },
  delays: {
    idleTtl: ({ context }) => context.idleTtlMs,
  },
}).createMachine({
  id: "workerSlot",
  initial: "cold",
  context: ({ input }) => ({
    slotId: input.slotId,
    idleTtlMs: input.idleTtlMs,
    job: null,
    pending: null,
    progress: 0,
    stage: "",
    result: null,
    error: null,
  }),
  states: {
    cold: {
      on: {
        RUN: ({ event }) => ({ target: "running", context: beginRun(event.job) }),
      },
    },
    running: {
      invoke: {
        src: "runJob",
        input: ({ context }) => ({
          slotId: context.slotId,
          job: requireJob(context),
        }),
        onDone: { target: "ready" },
        onError: ({ event }) => ({
          target: "crashed",
          context: { error: describeCause(event.error.cause) },
        }),
      },
      on: {
        PROGRESS: {
          context: ({ event }) => ({
            progress: Math.max(0, Math.min(100, event.pct)),
            stage: event.stage,
          }),
        },
        JOB_RESULT: {
          target: "ready",
          context: ({ event }) => ({
            progress: 100,
            stage: "Done",
            result: event.result,
            error: null,
          }),
        },
        JOB_FAILED: {
          target: "ready",
          context: ({ event }) => ({ result: null, error: event.message }),
        },
        CANCEL: { target: "cancelling" },
      },
    },
    ready: {
      after: {
        idleTtl: { target: "stopping" },
      },
      on: {
        RUN: ({ event }) => ({ target: "running", context: beginRun(event.job) }),
        TERMINATE: { target: "stopping" },
      },
    },
    cancelling: {
      invoke: {
        src: "cancelJob",
        input: ({ context }) => ({ slotId: context.slotId }),
        onDone: { target: "cold", context: clear },
        onError: ({ event }) => ({
          target: "crashed",
          context: { error: describeCause(event.error.cause) },
        }),
      },
    },
    stopping: {
      invoke: {
        src: "terminateJob",
        input: ({ context }) => ({ slotId: context.slotId }),
        onDone: ({ context }) =>
          context.pending === null
            ? { target: "cold", context: clear }
            : { target: "running", context: beginRun(context.pending) },
        onError: ({ event }) => ({
          target: "crashed",
          context: { error: describeCause(event.error.cause) },
        }),
      },
      on: {
        RUN: ({ event }) => ({
          context: { pending: event.job },
        }),
      },
    },
    crashed: {
      on: {
        RETRY: { target: "cold", context: clear },
        TERMINATE: { target: "cold", context: clear },
      },
    },
  },
})
