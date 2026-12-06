// oxlint-disable effecttsgo/strict-effect-provide -- each test is an application entry point
import { assert, describe, it } from "@effect/vitest"
import { Effect, Fiber, Stream } from "effect"
import { defineJob, F, type JobDefinition, type JobMeta } from "@liteutils/toolkit"
import type { JobWorkerRequest } from "@liteutils/services"
import { runJobOnMain } from "./jobRunner.ts"

const fields = {
  name: F.text("Name", "default"),
  mode: F.choice("Mode", "fast", [
    ["fast", "Fast"],
    ["careful", "Careful"],
  ]),
}

const meta: JobMeta<typeof fields> = {
  id: "fake-job",
  icon: "file",
  kind: "job",
  fields,
  accepts: {
    tokens: ["any"],
    mimes: ["application/octet-stream"],
    extensions: [".bin"],
    multiple: false,
  },
  primaryAction: "Run",
  produces: { type: "files", tokens: ["any"], arity: "one" },
  presets: [
    {
      slug: "fake-job",
      name: "Fake Job",
      description: "A fake job used by the main-thread route tests.",
      category: "files" as const,
      keywords: ["fake"],
      defaults: { name: "preset-default" },
      locked: { mode: "careful" as const },
      copy: { faq: [{ q: "What is this?", a: "A test double." }] },
    },
  ],
}

const request = (overrides: Partial<JobWorkerRequest> = {}): JobWorkerRequest => ({
  type: "job",
  jobId: "job-1",
  implId: "fake-job",
  files: [],
  values: { name: "typed" },
  presetSlug: "fake-job",
  ...overrides,
})

const definitionWith = (run: JobDefinition<typeof fields>["run"]): JobDefinition<typeof fields> =>
  defineJob(meta, { runsIn: "main", run })

describe("runJobOnMain", () => {
  it.effect("merges preset defaults and locked values, then emits progress and the result", () =>
    Effect.gen(function* () {
      let seen: { name: string; mode: string } | undefined
      const definition = definitionWith(async (input, ctx) => {
        seen = { name: input.values.name, mode: input.values.mode }
        ctx.progress(30, "Working")
        return { blocks: [], primaryText: "done" }
      })

      const events = yield* runJobOnMain(request(), definition).pipe(Stream.runCollect)

      assert.deepStrictEqual(seen, { name: "typed", mode: "careful" })
      assert.deepStrictEqual(events, [
        { type: "progress", pct: 30, stage: "Working" },
        { type: "result", result: { blocks: [], primaryText: "done" } },
      ])
    }),
  )

  it.effect("turns a thrown job error into a typed failure", () =>
    Effect.gen(function* () {
      const definition = definitionWith(async () => {
        throw new Error("The PDF is encrypted.")
      })

      const failure = yield* runJobOnMain(request(), definition).pipe(
        Stream.runCollect,
        Effect.flip,
      )
      assert.strictEqual(failure._tag, "ToolExecutionError")
      assert.match(failure.message, /encrypted/)
    }),
  )

  it.effect("aborts the job signal when the stream stops early", () =>
    Effect.gen(function* () {
      let signal: AbortSignal | undefined
      const definition = definitionWith(
        (_input, ctx) =>
          new Promise((resolve) => {
            signal = ctx.signal
            ctx.progress(10, "Started")
            ctx.signal.addEventListener("abort", () => {
              resolve({ blocks: [], primaryText: "aborted" })
            })
          }),
      )

      yield* runJobOnMain(request(), definition).pipe(
        Stream.take(1),
        Stream.runCollect,
        Effect.forkScoped,
        Effect.flatMap(Fiber.join),
      )
      assert.strictEqual(signal?.aborted, true)
    }),
  )
})
