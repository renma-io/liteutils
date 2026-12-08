import { describe, expect, it } from "vitest"
import { Effect, Stream } from "effect"
import { ToolExecutionError } from "@liteutils/domain"
import { fileItem, textItem, type Item, type PlannedStep } from "@liteutils/flow"
import {
  F,
  defineJob,
  defineWorkspace,
  type Fields,
  type JobDefinition,
  type JobMeta,
  type WorkspaceMeta,
} from "@liteutils/toolkit"
import type { JobPoolApi } from "../workers/JobPool.ts"
import { asRunnableDefinition } from "../workers/jobValues.ts"
import { makeStepRunner, type JobStepOptions } from "./stepRunner.ts"

const fields = {
  width: F.number("Width", 800, { min: 1 }),
}

const meta: JobMeta<Fields> = {
  id: "fake-job",
  icon: "resize",
  kind: "job",
  fields,
  accepts: {
    tokens: ["image"],
    mimes: ["image/*"],
    extensions: [".png"],
    multiple: true,
    min: 1,
  },
  primaryAction: "Resize",
  produces: { type: "files", tokens: ["image"], arity: "many" },
  presets: [
    {
      slug: "fake-job",
      name: "Fake Job",
      description: "A fake job used by the flow step runner tests.",
      category: "images",
      keywords: ["fake", "job", "test"],
      defaults: { width: 800 },
      copy: { faq: [{ q: "What is this?", a: "A test double." }] },
    },
  ],
}

const definition = (
  runsIn: JobDefinition<Fields>["runsIn"],
  run: JobDefinition<Fields>["run"],
): JobDefinition<Fields> => defineJob(meta, { runsIn, run })

const step = (kind: PlannedStep["kind"] = "job"): PlannedStep => ({
  stepId: "s1",
  tool: "fake-job",
  impl: "fake-job",
  kind,
  mode: "all",
  adapt: "none",
})

const failingExecutor = {
  run: (input: { readonly toolSlug: string }) =>
    Stream.fail(
      new ToolExecutionError({
        toolSlug: input.toolSlug,
        message: "The test must not use a legacy executor.",
      }),
    ),
}

const run = (
  jobs: JobStepOptions,
  items: ReadonlyArray<Item>,
  values: Readonly<Record<string, unknown>> = {},
) =>
  Effect.runPromise(
    makeStepRunner(failingExecutor, jobs).run(step(), values, items, {
      signal: new AbortController().signal,
      progress: () => undefined,
    }),
  )

const runWithProgress = (
  jobs: JobStepOptions,
  items: ReadonlyArray<Item>,
  values: Readonly<Record<string, unknown>> = {},
): Promise<{
  readonly value: Awaited<ReturnType<typeof run>>
  readonly progress: ReadonlyArray<readonly [number, string]>
}> => {
  const progress: Array<readonly [number, string]> = []
  return Effect.runPromise(
    Effect.map(
      makeStepRunner(failingExecutor, jobs).run(step(), values, items, {
        signal: new AbortController().signal,
        progress: (pct, stage) => progress.push([pct, stage]),
      }),
      (value) => ({ value, progress }),
    ),
  )
}

describe("job StepRunner", () => {
  it("routes a worker job through the pool and forwards only its file output", async () => {
    const requests: Array<Parameters<JobPoolApi["run"]>[0]> = []
    const lanes: Array<Parameters<JobPoolApi["run"]>[1]> = []
    const output = new File(["resized"], "photo-1600x1200.png", { type: "image/png" })
    const pool: Pick<JobPoolApi, "run"> = {
      run: (request, lane) => {
        requests.push(request)
        lanes.push(lane)
        return Stream.make(
          { type: "progress" as const, pct: 40, stage: "Resizing" },
          {
            type: "result" as const,
            result: {
              blocks: [
                { kind: "file" as const, name: output.name, mime: output.type, data: output },
              ],
              primaryText: "Resized photo.png.",
            },
          },
        )
      },
    }
    const worker = definition("worker", async () => {
      throw new Error("the worker definition must not run in this process")
    })
    const input = fileItem({
      file: new File(["source"], "photo.png", { type: "image/png" }),
      source: "stack-1",
      path: "trips/photo.png",
    })

    const { value, progress } = await runWithProgress(
      {
        pool,
        loadDefinition: async () => worker,
        nextJobId: () => "job-test",
      },
      [input],
      { width: 1600 },
    )

    expect(requests).toHaveLength(1)
    expect(requests[0]).toMatchObject({
      type: "job",
      jobId: "job-test",
      implId: "fake-job",
      presetSlug: "fake-job",
      values: { width: 1600 },
    })
    expect(requests[0]?.files.map((file) => file.name)).toEqual(["photo.png"])
    expect(lanes).toEqual(["foreground"])
    expect(progress).toEqual([[40, "Resizing"]])
    expect(value.result.blocks).toHaveLength(1)
    expect(value.result.primaryText).toBe("Resized photo.png.")
    // The receipt stays on the result; only the declared file output travels,
    // otherwise an "each" step would also run on the receipt.
    expect(value.items).toHaveLength(1)
    expect(value.items[0]).toMatchObject({
      type: "file",
      path: "photo-1600x1200.png",
      source: "stack-1",
    })
  })

  it("runs a main-thread job with decoded values and progress", async () => {
    const seen: Array<{ readonly width: unknown; readonly files: ReadonlyArray<string> }> = []
    const main = definition("main", async (input, ctx) => {
      seen.push({ width: input.values["width"], files: input.files.map((file) => file.name) })
      ctx.progress(25, "Working")
      return { blocks: [], primaryText: '{"ok":true}' }
    })
    const { value, progress } = await runWithProgress(
      { loadDefinition: async () => main },
      [
        fileItem({
          file: new File(["source"], "photo.png", { type: "image/png" }),
          source: "stack-1",
        }),
      ],
      { width: 1024 },
    )

    expect(seen).toEqual([{ width: 1024, files: ["photo.png"] }])
    expect(progress).toEqual([[25, "Working"]])
    expect(value.items).toHaveLength(1)
    expect(value.items[0]).toMatchObject({
      type: "text",
      text: '{"ok":true}',
      path: "photo.txt",
      source: "stack-1",
    })
  })

  it("uses the text item's naming hint for a text result", async () => {
    const main = definition("main", async () => ({ blocks: [], primaryText: "hello" }))
    const value = await run({ loadDefinition: async () => main }, [
      textItem({ text: "input", path: "notes/today.md", source: "s" }),
    ])
    expect(value.items[0]).toMatchObject({
      type: "text",
      text: "hello",
      path: "notes/today.md",
      source: "s",
    })
  })

  it("turns a job failure into a StepFailure", async () => {
    const main = definition("main", async () => {
      throw new Error("The image is damaged.")
    })
    const failure = await Effect.runPromise(
      Effect.flip(
        makeStepRunner(failingExecutor, { loadDefinition: async () => main }).run(step(), {}, [], {
          signal: new AbortController().signal,
          progress: () => undefined,
        }),
      ),
    )
    expect(failure._tag).toBe("StepFailure")
    expect(failure.message).toMatch(/damaged/)
  })

  it("fails clearly when a worker job has no pool", async () => {
    const worker = definition("worker", async () => ({ blocks: [] }))
    const failure = await Effect.runPromise(
      Effect.flip(
        makeStepRunner(failingExecutor, { loadDefinition: async () => worker }).run(
          step(),
          {},
          [],
          { signal: new AbortController().signal, progress: () => undefined },
        ),
      ),
    )
    expect(failure.message).toMatch(/worker pool is not available/)
  })

  it("routes a workspace batch through the worker pool like a job", async () => {
    const workspaceMeta: WorkspaceMeta<Fields> = {
      ...meta,
      kind: "workspace",
      accepts: meta.accepts,
      produces: { type: "text", format: "text" },
    }
    const workspace = defineWorkspace(workspaceMeta, {
      component: async () => ({ default: {} }),
      batch: {
        runsIn: "worker",
        run: async () => {
          throw new Error("the worker batch must not run in this process")
        },
      },
    })
    const runnable = asRunnableDefinition(workspace)
    const requests: Array<Parameters<JobPoolApi["run"]>[0]> = []
    const pool: Pick<JobPoolApi, "run"> = {
      run: (request) => {
        requests.push(request)
        return Stream.make({
          type: "result" as const,
          result: { blocks: [], primaryText: "organized 1" },
        })
      },
    }
    const value = await Effect.runPromise(
      makeStepRunner(failingExecutor, {
        pool,
        loadDefinition: async () => runnable,
      }).run(
        { ...step("workspace"), mode: "each" },
        {},
        [
          fileItem({
            file: new File(["pdf"], "report.pdf", { type: "application/pdf" }),
            source: "stack-1",
            path: "report.pdf",
          }),
        ],
        { signal: new AbortController().signal, progress: () => undefined },
      ),
    )
    expect(requests[0]?.implId).toBe("fake-job")
    expect(value.result.primaryText).toBe("organized 1")
  })

  it("leaves a legacy step on the frozen executor", async () => {
    let called = 0
    const executor = {
      run: (input: { readonly toolSlug: string }) => {
        called += 1
        return Stream.make({
          type: "OUTPUTS" as const,
          outputs: [],
          text: `legacy:${input.toolSlug}`,
          result: null,
        })
      },
    }
    const legacyStep: PlannedStep = {
      ...step("legacy"),
      tool: "image-convert",
      impl: "legacy",
    }
    const value = await Effect.runPromise(
      makeStepRunner(executor).run(legacyStep, {}, [], {
        signal: new AbortController().signal,
        progress: () => undefined,
      }),
    )
    expect(called).toBe(1)
    expect(value.result.primaryText).toBe("legacy:image-convert")
  })
})
