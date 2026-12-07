import { Cause, Effect, Schema } from "effect"
import { createEffectLogic, createSnapshotCodec, setupEffect } from "@xstate/effect"
import { WorkspaceFile, WORKSPACE_QUOTA_BYTES } from "@liteutils/domain"
import { FileWorkspace, MagicSniffer, ToolMatcher } from "@liteutils/services"

export const WORKSPACE_MACHINE_VERSION = "1.0.0"

const sniffFiles = createEffectLogic({
  schemas: {
    input: Schema.Struct({ fileIds: Schema.Array(Schema.String) }),
    output: Schema.Struct({
      mimes: Schema.Array(Schema.String),
      suggestions: Schema.Array(Schema.String),
    }),
  },
  effect: ({ input }) =>
    Effect.gen(function* () {
      const workspace = yield* FileWorkspace
      const sniffer = yield* MagicSniffer
      const matcher = yield* ToolMatcher
      const files = yield* workspace.resolveFiles(input.fileIds)
      const mimes = yield* Effect.forEach(
        files,
        (file) => sniffer.detectMime(file).pipe(Effect.map((detected) => detected.detectedMime)),
        { concurrency: "unbounded" },
      )
      const suggestions = yield* matcher.suggest(mimes)
      return { mimes, suggestions }
    }),
})

export const WorkspaceContext = Schema.Struct({
  files: Schema.Array(WorkspaceFile),
  mimes: Schema.Array(Schema.String),
  suggestions: Schema.Array(Schema.String),
  selectedTool: Schema.NullOr(Schema.String),
  retainedBytes: Schema.Finite,
  quotaBytes: Schema.Finite,
  error: Schema.NullOr(Schema.String),
})
export type WorkspaceContext = typeof WorkspaceContext.Type

export const workspaceOrchestratorMachine = setupEffect({
  schemas: {
    input: Schema.Struct({
      quotaBytes: Schema.Finite,
    }),
    context: WorkspaceContext,
    events: {
      FILES_ADDED: Schema.Struct({
        files: Schema.Array(WorkspaceFile),
        fileIds: Schema.Array(Schema.String),
      }),
      FILES_REJECTED: Schema.Struct({ reason: Schema.String }),
      SELECT_TOOL: Schema.Struct({ slug: Schema.String }),
      RETAIN: Schema.Struct({ retainedBytes: Schema.Finite }),
      EVICT: Schema.Struct({ bytes: Schema.Finite }),
      CLEAR: Schema.Struct({}),
      DISMISS_QUOTA: Schema.Struct({}),
    },
  },
  actors: { sniffFiles },
  guards: {
    fitsQuota: (retainedBytes: number, quotaBytes: number, requested: number) =>
      retainedBytes + requested <= quotaBytes,
    fitsAfterEvict: (retainedBytes: number, quotaBytes: number, evicted: number) =>
      retainedBytes - evicted <= quotaBytes,
  },
}).createMachine({
  id: "workspaceOrchestrator",
  version: WORKSPACE_MACHINE_VERSION,
  initial: "empty",
  context: ({ input }) => ({
    files: [],
    mimes: [],
    suggestions: [],
    selectedTool: null,
    retainedBytes: 0,
    quotaBytes: input.quotaBytes,
    error: null,
  }),
  states: {
    empty: {
      on: {
        FILES_ADDED: {
          target: "sniffing",
          context: ({ event }) => ({
            files: event.files,
            mimes: [],
            suggestions: [],
            selectedTool: null,
            error: null,
          }),
        },
        FILES_REJECTED: {
          context: ({ event }) => ({ error: event.reason }),
        },
      },
    },
    sniffing: {
      invoke: {
        src: "sniffFiles",
        input: ({ context }) => ({ fileIds: context.files.map((file) => file.id) }),
        onDone: ({ event }) => ({
          target: "routingSuggestions",
          context: {
            mimes: event.output.mimes,
            suggestions: event.output.suggestions,
          },
        }),
        onError: ({ event }) => ({
          target: "empty",
          context: { error: Cause.pretty(event.error.cause) },
        }),
      },
      on: {
        CLEAR: { target: "empty" },
      },
    },
    routingSuggestions: {
      on: {
        SELECT_TOOL: {
          target: "active",
          context: ({ event }) => ({ selectedTool: event.slug, error: null }),
        },
        CLEAR: { target: "empty" },
      },
    },
    active: {
      on: {
        RETAIN: ({ context, event, guards }) => {
          const retainedBytes = context.retainedBytes + event.retainedBytes
          if (guards.fitsQuota(context.retainedBytes, context.quotaBytes, event.retainedBytes)) {
            return {
              target: "active",
              context: {
                retainedBytes,
                error: null,
              },
            }
          }
          return {
            target: "quotaWarning",
            context: {
              retainedBytes,
              error: `Adding ${event.retainedBytes} bytes would exceed the ${context.quotaBytes} byte workspace budget.`,
            },
          }
        },
        EVICT: ({ context, event }) => ({
          target: "active",
          context: {
            retainedBytes: Math.max(0, context.retainedBytes - event.bytes),
            error: null,
          },
        }),
        CLEAR: { target: "empty" },
      },
    },
    quotaWarning: {
      on: {
        EVICT: ({ context, event, guards }) => {
          const retainedBytes = Math.max(0, context.retainedBytes - event.bytes)
          if (guards.fitsAfterEvict(context.retainedBytes, context.quotaBytes, event.bytes)) {
            return {
              target: "active",
              context: {
                retainedBytes,
                error: null,
              },
            }
          }
          return {
            target: "quotaWarning",
            context: { retainedBytes },
          }
        },
        DISMISS_QUOTA: { target: "active" },
        CLEAR: { target: "empty" },
      },
    },
  },
})

export const WorkspaceSnapshot = Schema.Struct({
  status: Schema.Literals(["active", "done", "error", "stopped"]),
  context: WorkspaceContext,
  value: Schema.Unknown,
  children: Schema.Record(Schema.String, Schema.Unknown),
  machine: Schema.Struct({
    id: Schema.Literal("workspaceOrchestrator"),
    version: Schema.Literal(WORKSPACE_MACHINE_VERSION),
  }),
})
export type WorkspaceSnapshot = typeof WorkspaceSnapshot.Type

/**
 * Persisted workspace metadata references OPFS paths, never raw bytes. The codec
 * makes IndexedDB snapshots versioned and schema-validated.
 */
export const workspaceSnapshotCodec = createSnapshotCodec(
  workspaceOrchestratorMachine,
  WorkspaceSnapshot,
)

export const defaultWorkspaceQuota = WORKSPACE_QUOTA_BYTES
