import { Command } from "effect/ui"
import { Cause, Effect, Option, Result, Schema } from "effect"
import { FileArtifact, ToolError, errorMessage } from "@liteutils/domain"
import { getTool } from "@liteutils/tools-catalog"
import { artifactFile } from "@liteutils/tools-catalog/artifacts"
import { artifactOf, baseName } from "@liteutils/tools-catalog/core"
import { FileWorkspace, ToolExecutor, type FileWorkspaceApi } from "@liteutils/services"
import { RecipeStep } from "../recipeStore.ts"
import {
  fileItem,
  legacyRecipeToRecipe,
  normalizeRecipe,
  textItem,
  type FlowEvent,
  type Item,
} from "@liteutils/flow"
import { recipeCatalog } from "../flow/catalog.ts"
import type { JobStepOptions } from "../flow/stepRunner.ts"
import { JobPool } from "../workers/JobPool.ts"
import {
  firstFailure,
  flowInputFor,
  outputName,
  planRecipe,
  resultText,
  runPlan,
} from "../flow/legacy.ts"

/**
 * One file in a stack run. `artifacts` keeps the serializable metadata for the
 * files this input produced; StackPage combines those artifacts into a ZIP
 * after every item has settled. The legacy per-run `zipUrl`/`zipName` stay on
 * the result for callers that used the old command shape, but the stack page
 * builds its own combined archive.
 */
export const StackItemSchema = Schema.Struct({
  fileId: Schema.String,
  name: Schema.String,
  status: Schema.Literals(["done", "failed"]),
  detail: Schema.String,
  outputNames: Schema.Array(Schema.String),
  artifacts: Schema.Array(FileArtifact),
})
export type StackItem = typeof StackItemSchema.Type

const StackResult = Schema.Struct({
  items: Schema.Array(StackItemSchema),
  zipUrl: Schema.NullOr(Schema.String),
  zipName: Schema.NullOr(Schema.String),
})
export type StackResult = typeof StackResult.Type

export interface StackZipOutput {
  readonly name: string
  readonly artifacts: ReadonlyArray<FileArtifact>
}

const failureItem = (fileId: string, name: string, detail: string): StackItem => ({
  fileId,
  name,
  status: "failed",
  detail,
  outputNames: [],
  artifacts: [],
})

const failureResult = (message: string, fileId: string): StackResult => ({
  items: [failureItem(fileId, "Stack", message)],
  zipUrl: null,
  zipName: null,
})

const describeCause = (cause: Cause.Cause<unknown>): string => {
  const failure = Cause.findErrorOption(cause)
  if (Option.isSome(failure)) {
    const error = failure.value
    if (Schema.is(ToolError)(error)) return errorMessage(error)
    if (typeof error === "string" && error.trim().length > 0) return error
    if (error instanceof Error && error.message.trim().length > 0) return error.message
  }
  const defect = Cause.findDefect(cause)
  if (Result.isSuccess(defect)) {
    const value = defect.success
    if (value instanceof Error && value.message.trim().length > 0) return value.message
    if (typeof value === "string" && value.trim().length > 0) return value
  }
  return "The tool could not finish this file."
}

const pathPart = (value: string): string =>
  value.trim().length === 0 ? "file" : value.replaceAll("/", "-").replaceAll("\\", "-")

/**
 * Turn finished stack outputs into one downloadable ZIP. This only reads the
 * files tools already produced (through `artifactFile`), so clicking retry or
 * removing a receipt never runs a tool again.
 */
export const buildStackZip = async (
  slug: string,
  outputs: ReadonlyArray<StackZipOutput>,
): Promise<{ zipUrl: string; zipName: string } | null> => {
  const entries: Record<string, Uint8Array> = {}
  let sourceNumber = 0

  for (const output of outputs) {
    sourceNumber += 1
    const folder = `stack/${String(sourceNumber).padStart(2, "0")}-${pathPart(baseName(output.name))}`
    const usedNames = new Set<string>()
    for (const artifact of output.artifacts) {
      let bytes: ArrayBuffer | undefined
      try {
        const file = artifactFile(artifact.id)
        if (file !== undefined) {
          bytes = await file.arrayBuffer()
        } else if (artifact.objectUrl !== undefined) {
          bytes = await fetch(artifact.objectUrl)
            .then((response) => (response.ok ? response.arrayBuffer() : undefined))
            .catch(() => undefined)
        }
      } catch {
        bytes = undefined
      }
      if (bytes === undefined) continue

      let name = pathPart(artifact.name)
      if (usedNames.has(name)) {
        const dot = name.lastIndexOf(".")
        const stem = dot === -1 ? name : name.slice(0, dot)
        const extension = dot === -1 ? "" : name.slice(dot)
        let suffix = 2
        while (usedNames.has(`${stem}-${suffix}${extension}`)) suffix += 1
        name = `${stem}-${suffix}${extension}`
      }
      usedNames.add(name)
      entries[`${folder}/${name}`] = new Uint8Array(bytes)
    }
  }

  if (Object.keys(entries).length === 0) return null

  try {
    const { zipSync } = await import("fflate")
    const zipped = zipSync(entries, { level: 6 })
    return {
      zipUrl: URL.createObjectURL(
        new Blob([zipped.buffer as ArrayBuffer], { type: "application/zip" }),
      ),
      zipName: `${baseName(slug)}-stack.zip`,
    }
  } catch {
    return null
  }
}

interface StackArgs {
  readonly slug: string
  readonly ids: ReadonlyArray<string>
  readonly text: string
  readonly values: Readonly<Record<string, string>>
  readonly steps?: ReadonlyArray<RecipeStep> | undefined
}

const textArtifact = (text: string, name: string): FileArtifact =>
  artifactOf(new File([text], pathPart(name) || "result.txt", { type: "text/plain" }))

const outputArtifacts = (
  events: ReadonlyArray<FlowEvent>,
  output: { readonly naming: string; readonly deliver: string },
  text: string,
  sourceName: string,
  index: number,
): ReadonlyArray<FileArtifact> => {
  if (output.deliver === "files") {
    return [textArtifact(text, outputName(output.naming, sourceName, index))]
  }
  const done = events.findLast((event) => event.type === "FlowDone")
  const items = done?.type === "FlowDone" ? done.items : []
  const files = items.flatMap((item: Item) => (item.type === "file" ? [item.file] : []))
  const artifacts = files.map((file) => artifactOf(file))
  if (artifacts.length > 0) return artifacts
  if (text.length > 0) return [textArtifact(text, "result.txt")]
  return []
}

const runStack = (
  args: StackArgs,
  workspace: FileWorkspaceApi,
  executor: import("@liteutils/services").ToolExecutorApi,
  jobs: JobStepOptions | undefined,
) =>
  Effect.gen(function* () {
    const v1Steps: ReadonlyArray<RecipeStep> =
      args.steps !== undefined && args.steps.length > 0
        ? args.steps
        : [
            {
              id: "stack-tool",
              kind: "tool",
              toolSlug: args.slug,
              options: args.values,
            },
          ]
    if (args.steps !== undefined && args.steps.length > 0) {
      const missing = args.steps.find(
        (step) => (step.kind ?? "tool") === "tool" && getTool(step.toolSlug) === undefined,
      )
      if (missing !== undefined) {
        return failureResult(
          `The recipe includes an unknown tool: ${missing.toolSlug}.`,
          args.ids[0] ?? "",
        )
      }
    } else if (args.steps === undefined && getTool(args.slug) === undefined) {
      return failureResult("Choose a file tool or a saved recipe first.", args.ids[0] ?? "")
    }

    const flowRecipe = yield* Effect.promise(async () => {
      const base = legacyRecipeToRecipe({ name: "", steps: v1Steps }, getTool)
      return normalizeRecipe(base, recipeCatalog)
    })

    const runOne = (id: string, index: number) =>
      Effect.gen(function* () {
        const files = yield* workspace.resolveFiles([id])
        const file = files[0]
        if (file === undefined) {
          return failureItem(
            id,
            `file-${index + 1}`,
            "That file is no longer in this tab. Add it to the stack again.",
          )
        }

        const input = flowInputFor(flowRecipe.steps, args.text, [id])
        const items: ReadonlyArray<Item> =
          input.type === "text"
            ? [textItem({ text: args.text, source: id, path: file.name })]
            : input.type === "files"
              ? [fileItem({ file, source: id, path: file.name })]
              : []
        const flowPlan = planRecipe(flowRecipe, input)
        const issue = flowPlan.issues[0]
        if (issue !== undefined) {
          return failureItem(id, file.name, issue.message)
        }
        const events = yield* runPlan(executor, flowPlan, flowRecipe, items, args.text, jobs)
        const failure = firstFailure(events)
        if (failure !== undefined) {
          return failureItem(id, file.name, failure)
        }
        const done = events.findLast((event) => event.type === "StepDone")
        if (done?.type !== "StepDone") {
          return failureItem(id, file.name, "The tool did not report a result for this file.")
        }
        const text = resultText(done.result)
        const artifacts = outputArtifacts(events, flowRecipe.output, text, file.name, index)
        return {
          fileId: id,
          name: file.name,
          status: "done" as const,
          detail:
            artifacts.length > 0
              ? `${artifacts.length} output${artifacts.length === 1 ? "" : "s"}`
              : "Finished with no outputs",
          outputNames: artifacts.map((artifact) => artifact.name),
          artifacts,
        }
      }).pipe(
        Effect.catchCause((cause) =>
          Effect.succeed(failureItem(id, `file-${index + 1}`, describeCause(cause))),
        ),
      )

    const items = yield* Effect.forEach(args.ids, runOne, { concurrency: 1 })
    return { items, zipUrl: null, zipName: null }
  }).pipe(
    Effect.catchCause((cause) =>
      Effect.succeed(failureResult(describeCause(cause), args.ids[0] ?? "")),
    ),
  )

export class StackRun extends Command.Service<StackRun>()("@liteutils/web/StackRun", {
  args: {
    slug: Schema.String,
    ids: Schema.Array(Schema.String),
    text: Schema.String,
    values: Schema.Record(Schema.String, Schema.String),
    steps: Schema.optional(Schema.Array(RecipeStep)),
  },
  success: StackResult,
}) {
  static readonly layer = StackRun.toLayer(
    Effect.gen(function* () {
      const workspace = yield* FileWorkspace
      const executor = yield* ToolExecutor
      const pool = yield* Effect.serviceOption(JobPool)
      const jobs = Option.isSome(pool) ? { pool: pool.value } : undefined
      return (args: StackArgs) => runStack(args, workspace, executor, jobs)
    }),
  )
}
