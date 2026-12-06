import { Cause, Effect, Schema, Stream } from "effect"
import { createEffectEventStreamLogic, createEffectLogic, setupEffect } from "@xstate/effect"
import { EngineId, FileArtifact, ToolOptions, ToolPipelineInput } from "@liteutils/domain"
import { FileWorkspace, ToolExecutor, WasmLoader, WorkerPool } from "@liteutils/services"

const ensureEngine = createEffectLogic({
  schemas: {
    input: Schema.Struct({ engineId: Schema.String }),
  },
  effect: ({ input }) =>
    Effect.gen(function* () {
      if (input.engineId === "native") return
      const loader = yield* WasmLoader
      yield* Stream.runDrain(loader.load(input.engineId))
      const pool = yield* WorkerPool
      yield* pool.acquire(input.engineId).pipe(Effect.asVoid)
    }),
})

const executeTool = createEffectEventStreamLogic({
  schemas: {
    input: Schema.Struct({
      toolSlug: Schema.String,
      engineId: EngineId,
      inputIds: Schema.Array(Schema.String),
      options: ToolOptions,
    }),
  },
  stream: ({ input }) =>
    Stream.unwrap(
      Effect.gen(function* () {
        const workspace = yield* FileWorkspace
        const executor = yield* ToolExecutor
        const files =
          input.inputIds.length === 0 ? [] : yield* workspace.resolveFiles(input.inputIds)
        return executor.run({
          toolSlug: input.toolSlug,
          engineId: input.engineId,
          files,
          text: typeof input.options["text"] === "string" ? input.options["text"] : "",
          options: input.options,
        })
      }),
    ),
})

export const ToolPipelineContext = Schema.Struct({
  toolSlug: Schema.String,
  engineId: EngineId,
  timeoutMs: Schema.Finite,
  inputIds: Schema.Array(Schema.String),
  options: ToolOptions,
  progress: Schema.Finite,
  stage: Schema.String,
  outputs: Schema.Array(FileArtifact),
  resultText: Schema.String,
  result: Schema.NullOr(Schema.Unknown),
  error: Schema.NullOr(Schema.String),
})
export type ToolPipelineContext = typeof ToolPipelineContext.Type

export const ToolPipelineEvent = Schema.Union([
  Schema.Struct({
    type: Schema.Literal("RUN"),
    inputIds: Schema.Array(Schema.String),
    options: ToolOptions,
  }),
  Schema.Struct({ type: Schema.Literal("PROGRESS"), pct: Schema.Finite, stage: Schema.String }),
  Schema.Struct({
    type: Schema.Literal("OUTPUTS"),
    outputs: Schema.Array(FileArtifact),
    text: Schema.String,
    result: Schema.NullOr(Schema.Unknown),
  }),
  Schema.Struct({ type: Schema.Literal("CANCEL") }),
  Schema.Struct({ type: Schema.Literal("RETRY") }),
  Schema.Struct({ type: Schema.Literal("RESET") }),
])
export type ToolPipelineEvent = typeof ToolPipelineEvent.Type

const describeError = (error: { readonly cause: Cause.Cause<unknown> }): string =>
  Cause.pretty(error.cause)

interface RunEvent {
  readonly inputIds: ReadonlyArray<string>
  readonly options: ToolOptions
}

interface RunTransitionInput {
  readonly context: ToolPipelineContext
  readonly event: RunEvent
  readonly guards: {
    readonly needsWasmEngine: (engineId: string) => boolean
  }
}

/**
 * Every state that accepts a fresh run uses the same patch. Without this,
 * `RUN` from `completed` or `cancelled` would keep the previous tool inputs.
 */
const beginRun = ({ context, event, guards }: RunTransitionInput) => {
  const patch = {
    inputIds: [...event.inputIds],
    options: event.options,
    progress: 0,
    stage: "Starting",
    outputs: [],
    resultText: "",
    result: null,
    error: null,
  } as const

  if (guards.needsWasmEngine(context.engineId)) {
    return { target: "preparingEngine", context: { ...patch, stage: "Loading engine" } }
  }
  return { target: "processing", context: patch }
}

export const toolPipelineMachine = setupEffect({
  schemas: {
    input: ToolPipelineInput,
    context: ToolPipelineContext,
    events: {
      RUN: Schema.Struct({
        inputIds: Schema.Array(Schema.String),
        options: ToolOptions,
      }),
      PROGRESS: Schema.Struct({
        pct: Schema.Finite,
        stage: Schema.String,
      }),
      OUTPUTS: Schema.Struct({
        outputs: Schema.Array(FileArtifact),
        text: Schema.String,
        result: Schema.NullOr(Schema.Unknown),
      }),
      CANCEL: Schema.Struct({}),
      RETRY: Schema.Struct({}),
      RESET: Schema.Struct({}),
    },
  },
  actors: { ensureEngine, executeTool },
  guards: {
    needsWasmEngine: (engineId: string) => engineId !== "native",
  },
  delays: {
    executionTimeout: ({ context }) => context.timeoutMs,
  },
}).createMachine({
  id: "toolPipeline",
  initial: "idle",
  context: ({ input }) => ({
    toolSlug: input.toolSlug,
    engineId: input.engineId,
    timeoutMs: input.timeoutMs,
    inputIds: [],
    options: {},
    progress: 0,
    stage: "",
    outputs: [],
    resultText: "",
    result: null,
    error: null,
  }),
  states: {
    idle: {
      on: {
        RUN: beginRun,
      },
    },
    preparingEngine: {
      invoke: {
        src: "ensureEngine",
        input: ({ context }) => ({ engineId: context.engineId }),
        onDone: { target: "processing" },
        onError: ({ event }) => ({
          target: "failed",
          context: { error: describeError(event.error) },
        }),
      },
      on: { CANCEL: { target: "cancelled" } },
    },
    processing: {
      invoke: {
        src: "executeTool",
        input: ({ context }) => ({
          toolSlug: context.toolSlug,
          engineId: context.engineId,
          inputIds: context.inputIds,
          options: context.options,
        }),
        onDone: { target: "completed" },
        onError: ({ event }) => ({
          target: "failed",
          context: { error: describeError(event.error) },
        }),
      },
      after: {
        executionTimeout: {
          target: "failed",
          context: { error: "The engine exceeded its execution timeout." },
        },
      },
      on: {
        PROGRESS: {
          context: ({ event }) => ({ progress: event.pct, stage: event.stage }),
        },
        OUTPUTS: {
          context: ({ event }) => ({
            outputs: event.outputs,
            resultText: event.text,
            result: event.result,
            progress: 100,
          }),
        },
        CANCEL: { target: "cancelled" },
      },
    },
    completed: {
      on: {
        RUN: beginRun,
        RESET: { target: "idle" },
      },
    },
    failed: {
      on: {
        RUN: beginRun,
        RETRY: ({ context, guards }) => {
          const patch = {
            progress: 0,
            stage: "Retrying",
            outputs: [],
            resultText: "",
            result: null,
            error: null,
          } as const
          return guards.needsWasmEngine(context.engineId)
            ? { target: "preparingEngine", context: patch }
            : { target: "processing", context: patch }
        },
        RESET: { target: "idle" },
      },
    },
    cancelled: {
      on: {
        RUN: beginRun,
        RESET: { target: "idle" },
      },
    },
  },
})
