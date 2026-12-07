import { Effect, Stream } from "effect"
import {
  LEGACY_TRANSFORM_IMPL,
  plan,
  runFlow,
  type FlowEvent,
  type FlowInput,
  type Item,
  type Plan,
  type PlannedStep,
  type Recipe,
  type RecipeStep,
  StepRunner,
} from "@liteutils/flow"
import { toText, type Result } from "@liteutils/toolkit"
import { getTool } from "@liteutils/tools-catalog"
import { artifactOf } from "@liteutils/tools-catalog/core"
import type { FileArtifact } from "@liteutils/domain"
import type { ToolExecutorApi } from "@liteutils/services"
import { makeStepRunner, type JobStepOptions } from "./stepRunner.ts"
import { recipeCatalog } from "./catalog.ts"
import { legacyRecipeToRecipe, normalizeRecipe } from "@liteutils/flow"
import type { RecipeStep as LegacyRecipeStep } from "../recipeStore.ts"

/** Display labels for v1 transform steps in the frozen recipe panel. */
const TRANSFORM_LABELS: Readonly<Record<string, string>> = {
  trim: "Trim whitespace",
  uppercase: "Uppercase",
  lowercase: "Lowercase",
  "collapse-spaces": "Collapse spaces",
  "remove-blank-lines": "Remove blank lines",
  "dedupe-lines": "Remove duplicate lines",
  "sort-lines": "Sort lines",
  replace: "Find and replace",
}

const transformLabel = (operation: string): string => TRANSFORM_LABELS[operation] ?? "Transform"

/** Normalize the frozen v1 steps a legacy caller hands to the commands. */
export const normalizeLegacySteps = async (
  steps: ReadonlyArray<LegacyRecipeStep>,
): Promise<Recipe> => {
  const recipe = legacyRecipeToRecipe({ name: "", steps }, getTool)
  return normalizeRecipe(recipe, recipeCatalog)
}

const activeStep = (steps: ReadonlyArray<RecipeStep>): RecipeStep | undefined =>
  steps.find((step) => step.off !== true)

/** Pick the input the first step consumes, matching the legacy staging. */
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

export const stepValues = (
  recipe: Recipe,
): ReadonlyMap<string, Readonly<Record<string, unknown>>> =>
  new Map(recipe.steps.map((step) => [step.id, step.values]))

/** Run a plan with the web StepRunner and collect its events. */
export const runPlan = (
  executor: ToolExecutorApi,
  flowPlan: Plan,
  recipe: Recipe,
  inputs: ReadonlyArray<Item>,
  text = "",
  jobs?: JobStepOptions,
): Effect.Effect<ReadonlyArray<FlowEvent>> =>
  runFlow(flowPlan, stepValues(recipe), inputs, {
    fanIn: "stop",
    ...(text.length === 0 ? {} : { text }),
  }).pipe(Stream.runCollect, Effect.provideService(StepRunner, makeStepRunner(executor, jobs)))

export const resultText = (result: Result): string => {
  if (result.primaryText !== undefined) return result.primaryText
  if (result.blocks.some((block) => block.kind === "file")) return ""
  return toText(result)
}

export const resultArtifacts = (result: Result): ReadonlyArray<FileArtifact> =>
  result.blocks.flatMap((block) => {
    if (block.kind !== "file") return []
    const file =
      block.data instanceof File
        ? block.data
        : new File([block.data], block.name, { type: block.mime })
    return [artifactOf(file)]
  })

export const legacyStepName = (step: LegacyRecipeStep): string => {
  if ((step.kind ?? "tool") === "output") return "Output file"
  if ((step.kind ?? "tool") === "transform") {
    return `Transform · ${transformLabel(step.options["operation"] ?? "trim")}`
  }
  return getTool(step.toolSlug)?.name ?? step.toolSlug
}

export const plannedStepName = (
  step: PlannedStep,
  original: ReadonlyMap<string, LegacyRecipeStep>,
): string => {
  const v1 = original.get(step.stepId)
  if (v1 !== undefined) return legacyStepName(v1)
  if (step.impl === LEGACY_TRANSFORM_IMPL) return "Transform"
  return getTool(step.tool)?.name ?? step.tool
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

export const lastDone = (events: ReadonlyArray<FlowEvent>): FlowEvent | undefined =>
  events.findLast((event) => event.type === "StepDone")

export const firstFailure = (events: ReadonlyArray<FlowEvent>): string | undefined => {
  const failed = events.find((event) => event.type === "StepFailed")
  return failed?.type === "StepFailed" ? failed.message : undefined
}
