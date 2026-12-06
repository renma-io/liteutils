import { describe, expect, it } from "vitest"
import { Effect, Stream } from "effect"
import { fileItem, textItem, type Item } from "./item.ts"
import type { Plan, PlannedStep } from "./plan.ts"
import { runFlow, StepFailure, StepRunner, type FlowEvent } from "./engine.ts"

const planned = (stepId: string, mode: "each" | "all" = "each"): PlannedStep => ({
  stepId,
  tool: "stub",
  impl: "stub",
  kind: "legacy",
  mode,
  adapt: "none",
})

const planOf = (steps: ReadonlyArray<PlannedStep>): Plan => ({
  steps,
  issues: [],
  output: { type: "text", formats: ["text"] },
})

const collect = (
  plan: Plan,
  items: ReadonlyArray<Item>,
  runner: StepRunnerType,
  fanIn: "stop" | "skip-failed" = "stop",
): Promise<ReadonlyArray<FlowEvent>> =>
  Effect.runPromise(
    runFlow(plan, new Map(), items, { fanIn }).pipe(
      Stream.runCollect,
      Effect.provideService(StepRunner, runner),
    ),
  )

type StepRunnerType = ReturnType<typeof StepRunner.of>

const textOf = (items: ReadonlyArray<Item>, suffix: string): ReadonlyArray<Item> =>
  items.flatMap(
    (item): ReadonlyArray<Item> =>
      item.type === "text"
        ? [
            textItem({
              text: `${item.text}${suffix}`,
              source: item.source,
              path: item.path,
            }),
          ]
        : [item],
  )

describe("runFlow", () => {
  it("runs one step per item in each mode", async () => {
    const calls: Array<ReadonlyArray<Item>> = []
    const runner = StepRunner.of({
      run: (_step, _values, items) =>
        Effect.sync(() => {
          calls.push(items)
          return { result: { blocks: [], primaryText: "done" }, items: textOf(items, "!") }
        }),
    })
    const events = await collect(
      planOf([planned("s1")]),
      [textItem({ text: "a", source: "1" }), textItem({ text: "b", source: "2" })],
      runner,
    )
    expect(calls.map((items) => items.length)).toEqual([1, 1])
    expect(events.filter((event) => event.type === "StepDone")).toHaveLength(2)
    const done = events.at(-1)
    expect(done?.type).toBe("FlowDone")
    if (done?.type === "FlowDone") expect(done.items).toHaveLength(2)
  })

  it("runs an all step once with every item", async () => {
    const calls: Array<ReadonlyArray<Item>> = []
    const runner = StepRunner.of({
      run: (_step, _values, items) =>
        Effect.sync(() => {
          calls.push(items)
          return { result: { blocks: [] }, items }
        }),
    })
    await collect(
      planOf([planned("s1", "all")]),
      [textItem({ text: "a", source: "1" }), textItem({ text: "b", source: "2" })],
      runner,
    )
    expect(calls).toHaveLength(1)
    expect(calls[0]).toHaveLength(2)
  })

  it("ends only the failing lineage, and can keep it in skip-failed", async () => {
    const failing = StepRunner.of({
      run: (_step, _values, items) =>
        items.some((item) => item.source === "2")
          ? Effect.fail(new StepFailure({ message: "second input failed" }))
          : Effect.succeed({
              result: { blocks: [], primaryText: "ok" },
              items: textOf(items, "!"),
            }),
    })
    const stopped = await collect(
      planOf([planned("s1"), planned("s2")]),
      [textItem({ text: "a", source: "1" }), textItem({ text: "b", source: "2" })],
      failing,
    )
    expect(stopped.some((event) => event.type === "StepFailed")).toBe(true)
    const stoppedDone = stopped.at(-1)
    if (stoppedDone?.type === "FlowDone") {
      expect(stoppedDone.items.map((item) => item.source)).toEqual(["1"])
    } else {
      throw new Error("flow did not finish")
    }

    const skipped = await collect(
      planOf([planned("s1"), planned("s2")]),
      [textItem({ text: "a", source: "1" }), textItem({ text: "b", source: "2" })],
      failing,
      "skip-failed",
    )
    expect(skipped.filter((event) => event.type === "StepDone")).toHaveLength(2)
    expect(skipped.filter((event) => event.type === "StepFailed")).toHaveLength(1)
    expect(skipped.at(-1)?.type).toBe("FlowDone")
  })

  it("runs a generator first step once with no input items", async () => {
    let calls = 0
    const runner = StepRunner.of({
      run: () =>
        Effect.sync(() => {
          calls += 1
          const made: Item = textItem({ text: "generated", source: "" })
          return { result: { blocks: [], primaryText: "generated" }, items: [made] }
        }),
    })
    const events = await collect(planOf([planned("s1")]), [], runner)
    expect(calls).toBe(1)
    const done = events.at(-1)
    if (done?.type === "FlowDone") expect(done.items).toHaveLength(1)
  })

  it("splits one input, runs each branch, then merges every survivor", async () => {
    const calls: Array<{ readonly step: string; readonly paths: ReadonlyArray<string> }> = []
    const runner = StepRunner.of({
      run: (step, _values, items) =>
        Effect.sync(() => {
          calls.push({
            step: step.stepId,
            paths: items.map((item) => item.path),
          })
          const source = items[0]?.source ?? ""
          if (step.stepId === "split") {
            const files = ["alpha.txt", "beta.txt"].map(
              (name) => new File([name], name, { type: "text/plain" }),
            )
            return {
              result: {
                blocks: files.map((file) => ({
                  kind: "file" as const,
                  name: file.name,
                  mime: file.type,
                  data: file,
                })),
              },
              items: files.map((file) => fileItem({ file, source })),
            }
          }
          if (step.stepId === "each") {
            const input = items[0]
            const text = `${input?.path ?? ""}:done`
            return {
              result: { blocks: [], primaryText: text },
              items: [textItem({ text, source, path: "result.txt" })],
            }
          }
          const merged = items
            .flatMap((item) => (item.type === "text" ? [item.text] : []))
            .join("|")
          return {
            result: { blocks: [], primaryText: merged },
            items: [textItem({ text: merged, source })],
          }
        }),
    })
    const plan: Plan = {
      steps: [planned("split"), planned("each"), planned("merge", "all")],
      issues: [],
      output: { type: "text", formats: ["text"] },
    }
    const events = await collect(
      plan,
      [fileItem({ file: new File(["seed"], "seed.txt"), source: "source-1" })],
      runner,
    )

    expect(calls).toEqual([
      { step: "split", paths: ["seed.txt"] },
      { step: "each", paths: ["alpha.txt"] },
      { step: "each", paths: ["beta.txt"] },
      { step: "merge", paths: ["result.txt", "result.txt"] },
    ])
    const done = events.at(-1)
    expect(done?.type).toBe("FlowDone")
    if (done?.type === "FlowDone") {
      expect(done.items).toHaveLength(1)
      expect(done.items[0]).toMatchObject({
        type: "text",
        text: "alpha.txt:done|beta.txt:done",
        source: "source-1",
      })
    }
  })

  it("adapts text to a file before the step runs", async () => {
    const seen: Array<Item> = []
    const runner = StepRunner.of({
      run: (_step, _values, items) =>
        Effect.sync(() => {
          seen.push(...items)
          return { result: { blocks: [] }, items: [] }
        }),
    })
    const step: PlannedStep = { ...planned("s1"), adapt: "text-to-file" }
    await collect(
      planOf([step]),
      [
        textItem({ text: "# Notes", format: "markdown", path: "notes/report.md" }),
        textItem({ text: "plain", format: "text", path: "notes/readme" }),
      ],
      runner,
    )
    expect(seen.map((item) => item.path)).toEqual(["report.md", "readme.txt"])
    expect(seen[0]).toMatchObject({ type: "file" })
    expect(seen[1]).toMatchObject({ type: "file" })
    if (seen[0]?.type === "file") {
      expect(seen[0].file.name).toBe("report.md")
      expect(seen[0].file.type).toBe("text/markdown")
    }
    if (seen[1]?.type === "file") {
      expect(seen[1].file.name).toBe("readme.txt")
      expect(seen[1].file.type).toBe("text/plain")
    }
  })

  it("adapts a text-like file to text before the step runs", async () => {
    const seen: Array<Item> = []
    const runner = StepRunner.of({
      run: (_step, _values, items) =>
        Effect.sync(() => {
          seen.push(...items)
          return { result: { blocks: [] }, items: [] }
        }),
    })
    const step: PlannedStep = { ...planned("s1"), adapt: "file-to-text" }
    await collect(
      planOf([step]),
      [fileItem({ file: new File(['{"ok":true}'], "payload.json"), source: "source-2" })],
      runner,
    )
    expect(seen).toHaveLength(1)
    expect(seen[0]).toMatchObject({
      type: "text",
      text: '{"ok":true}',
      format: "json",
      path: "payload.txt",
      source: "source-2",
    })
  })
})
