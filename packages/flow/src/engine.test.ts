import { describe, expect, it } from "vitest"
import { Effect, Stream } from "effect"
import { textItem, type Item } from "./item.ts"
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
})
