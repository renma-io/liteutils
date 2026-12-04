// oxlint-disable effecttsgo/strict-effect-provide -- each test is an application entry point
import { assert, describe, it } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { createEffectActor, send, waitFor } from "@xstate/effect"
import { FileWorkspace, MagicSniffer, ToolMatcher } from "@liteutils/services"
import { workspaceOrchestratorMachine } from "../src/workspaceOrchestratorMachine.ts"

const services = Layer.mergeAll(
  Layer.succeed(FileWorkspace, {
    addFiles: () => Effect.succeed([]),
    resolveFiles: () => Effect.succeed([new File(["x"], "a.png", { type: "image/png" })]),
    registerOutputs: () => Effect.succeed([]),
    evictOldest: () => Effect.succeed(0),
    usageBytes: Effect.succeed(0),
    clear: Effect.void,
  }),
  Layer.succeed(MagicSniffer, {
    detectMime: (file) =>
      Effect.succeed({
        declaredMime: file.type,
        detectedMime: "image/png",
        confidence: "certain" as const,
      }),
  }),
  Layer.succeed(ToolMatcher, {
    suggest: () => Effect.succeed(["image-resize"]),
  }),
)

describe("workspaceOrchestratorMachine", () => {
  it.effect("sniffs dropped files, suggests tools, and guards the workspace quota", () =>
    Effect.gen(function* () {
      const actor = yield* createEffectActor(workspaceOrchestratorMachine, {
        input: { quotaBytes: 100 },
      })

      yield* send(actor, {
        type: "FILES_ADDED",
        files: [
          {
            id: "f1",
            name: "a.png",
            mime: "image/png",
            size: 10,
            lastModified: 0,
          },
        ],
        fileIds: ["f1"],
      })

      const routed = yield* waitFor(actor, (state) => state.matches("routingSuggestions"))
      assert.deepStrictEqual(routed.context.suggestions, ["image-resize"])

      yield* send(actor, { type: "SELECT_TOOL", slug: "image-resize" })
      const chained = yield* waitFor(actor, (state) => state.matches("activeChain"))
      assert.deepStrictEqual(chained.context.chain, ["image-resize"])

      yield* send(actor, { type: "APPEND_STEP", slug: "image-convert", retainedBytes: 60 })
      const nearLimit = yield* waitFor(actor, (state) => state.context.retainedBytes === 60)
      assert.strictEqual(nearLimit.context.error, null)

      yield* send(actor, { type: "APPEND_STEP", slug: "pdf-merge", retainedBytes: 60 })
      const warned = yield* waitFor(actor, (state) => state.matches("quotaWarning"), {
        timeout: "5 seconds",
      })
      assert.strictEqual(warned.context.retainedBytes, 120)
      assert.ok(warned.context.error?.includes("budget") === true)
    }).pipe(Effect.provide(services), Effect.scoped),
  )
})
