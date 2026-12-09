import { Effect, Stream } from "effect"
import {
  LEGACY_TRANSFORM_IMPL,
  plan,
  runFlow,
  type FlowEvent,
  type FlowInput,
  type Item,
  type Plan,
  type Recipe,
  type RecipeStep,
  StepRunner,
} from "@liteutils/flow"
import { toText, type Result } from "@liteutils/toolkit"
import { getTool } from "@liteutils/tools-catalog"
import { makeStepRunner, type JobStepOptions } from "./stepRunner.ts"

const activeStep = (steps: ReadonlyArray<RecipeStep>): RecipeStep | undefined =>
  steps.find((step) => step.off !== true)

/** Pick the input the first step consumes. */
export const flowInputFor = (
  steps: ReadonlyArray<RecipeStep>,
  text: string,
  ids: ReadonlyArray<string>,
): FlowInput => {
  const first = activeStep(steps)
  if (first === undefined) return { type: "none" }
  if (first.impl === LEGACY_TRANSFORM_IMPL) return { type: "text" }
  const entry = getTool(first.tool)
  if (entry === undefined) {
    return ids.length > 0 ? { type: "files", tokens: ["any"], count: ids.length } : { type: "text" }
  }
  if (entry.io === null) {
    return ids.length > 0 ? { type: "files", tokens: ["any"], count: ids.length } : { type: "text" }
  }
  switch (entry.io.in.type) {
    case "none":
      return { type: "none" }
    case "text":
      return { type: "text" }
    case "files":
      return {
        type: "files",
        tokens: [...entry.io.in.tokens],
        count: ids.length,
      }
    case "unknown":
      return ids.length > 0
        ? { type: "files", tokens: ["any"], count: ids.length }
        : { type: "text" }
  }
}

export const planRecipe = (recipe: Recipe, input: FlowInput): Plan =>
  plan(recipe.steps, getTool, input)

const stepValues = (recipe: Recipe): ReadonlyMap<string, Readonly<Record<string, unknown>>> =>
  new Map(recipe.steps.map((step) => [step.id, step.values]))

/** Run a plan with the web StepRunner and collect its events. */
export const runPlan = (
  flowPlan: Plan,
  recipe: Recipe,
  inputs: ReadonlyArray<Item>,
  text = "",
  jobs?: JobStepOptions,
): Effect.Effect<ReadonlyArray<FlowEvent>> =>
  runFlow(flowPlan, stepValues(recipe), inputs, {
    fanIn: "stop",
    ...(text.length === 0 ? {} : { text }),
  }).pipe(Stream.runCollect, Effect.provideService(StepRunner, makeStepRunner(jobs)))

export const resultText = (result: Result): string => {
  if (result.primaryText !== undefined) return result.primaryText
  if (result.blocks.some((block) => block.kind === "file")) return ""
  return toText(result)
}

/** Resolve a recipe output naming template for one source file. */
export const outputName = (naming: string, sourceName: string, index = 0): string => {
  const dot = sourceName.lastIndexOf(".")
  const stem = dot <= 0 ? sourceName : sourceName.slice(0, dot)
  const extension = dot <= 0 ? "" : sourceName.slice(dot + 1)
  const date = new Date().toISOString().slice(0, 10)
  return naming
    .replaceAll("{name}", stem)
    .replaceAll("{ext}", extension)
    .replaceAll("{index}", String(index + 1))
    .replaceAll("{date}", date)
    .replaceAll("/", "-")
    .replaceAll("\\", "-")
}

export const firstFailure = (events: ReadonlyArray<FlowEvent>): string | undefined => {
  const failed = events.find((event) => event.type === "StepFailed")
  return failed?.type === "StepFailed" ? failed.message : undefined
}
